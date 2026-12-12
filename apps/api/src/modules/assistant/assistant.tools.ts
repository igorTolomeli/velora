import { z } from 'zod';
import { AppError } from '../../shared/errors/app-error.js';
import { logger } from '../../shared/logger.js';
import { normalizePhone } from '../../shared/phone.js';
import {
  addDays,
  daysBetween,
  describeLocalDateTime,
  formatMinuteOfDay,
  isValidLocalDate,
  toZonedIso,
  WEEKDAY_NAMES_PT,
  zonedParts,
} from '../../shared/time/zoned-time.js';
import type { CatalogService } from '../catalog/catalog.service.js';
import type { LocationDto, ServiceDto } from '../catalog/catalog.types.js';
import type { CustomerService } from '../customers/customer.service.js';
import type { AppointmentService, SchedulingTenant } from '../scheduling/appointment.service.js';
import type { Slot } from '../scheduling/availability.js';
import type { BusinessHoursService } from '../scheduling/business-hours.service.js';
import type { ToolDefinition } from './chat-model.js';
import type { ConversationService } from './conversation.service.js';

/** Days covered by one slot query from the assistant. */
export const ASSISTANT_SLOT_RANGE_DAYS = 7;
/** How far ahead the assistant looks for alternatives when the requested days are full. */
const ALTERNATIVE_SEARCH_DAYS = 14;
const MAX_SLOTS_PER_DAY = 4;
const MAX_SLOTS_RETURNED = 12;
export const MAX_BOOKINGS_PER_CONVERSATION = 3;

const uuidSchema = z.uuid();

// Strict-mode tool schemas: every property is required; optional values are nullable.
const TOOL_SCHEMAS = {
  get_services: z.strictObject({}),
  get_service_details: z.strictObject({
    service_id: z.string().describe('service_id returned by get_services.'),
  }),
  get_available_slots: z.strictObject({
    service_id: z.string().describe('service_id returned by get_services.'),
    location_id: z.string().describe('location_id of a location where the service is offered.'),
    date_from: z.string().describe('First local date to search, format YYYY-MM-DD.'),
    date_to: z
      .string()
      .nullable()
      .describe(
        `Last local date to search (YYYY-MM-DD), at most ${ASSISTANT_SLOT_RANGE_DAYS} days after date_from. null searches only date_from.`,
      ),
  }),
  find_or_create_customer: z.strictObject({
    full_name: z.string().describe('Customer full name as they provided it.'),
    phone: z.string().describe('Customer phone with area code (DDD), as they provided it.'),
    email: z.string().nullable().describe('Customer email, or null if not provided.'),
  }),
  create_appointment: z.strictObject({
    service_id: z.string().describe('service_id of the chosen service.'),
    location_id: z.string().describe('location_id of the chosen location.'),
    starts_at: z
      .string()
      .describe('starts_at of the chosen slot, exactly as returned by get_available_slots.'),
    customer_confirmed: z
      .boolean()
      .describe('true only after the customer explicitly confirmed the summarized booking.'),
  }),
  request_human_handoff: z.strictObject({
    reason: z.string().describe('Short reason for handing the conversation to the team.'),
  }),
} as const;

export type ToolName = keyof typeof TOOL_SCHEMAS;

const TOOL_DESCRIPTIONS: Record<ToolName, string> = {
  get_services:
    'Lists the active services (name, description, duration, price, locations) and the weekly business hours. Use before talking about services, prices, locations or hours.',
  get_service_details: 'Returns the details of one service and the locations where it is offered.',
  get_available_slots:
    'Returns real available start times for a service at a location. Only offer times returned here.',
  find_or_create_customer:
    'Identifies the customer for this conversation by phone, registering them if new. Call after collecting name and phone.',
  create_appointment:
    'Books the chosen slot for the identified customer. Call only after explicit customer confirmation.',
  request_human_handoff:
    'Hands the conversation to a human team member (customer asks for a person, complaints, clinical questions, emergencies, changes to existing bookings, or anything you cannot solve).',
};

/** Converts a zod schema to the JSON Schema subset OpenAI strict mode accepts. */
export function toStrictJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _ignored, ...json } = z.toJSONSchema(schema) as Record<string, unknown>;
  const properties = (json.properties ?? {}) as Record<string, unknown>;
  return { ...json, properties, required: Object.keys(properties), additionalProperties: false };
}

export const ASSISTANT_TOOLS: ToolDefinition[] = (Object.keys(TOOL_SCHEMAS) as ToolName[]).map(
  (name) => ({
    name,
    description: TOOL_DESCRIPTIONS[name],
    parameters: toStrictJsonSchema(TOOL_SCHEMAS[name]),
  }),
);

export interface ToolContext {
  tenant: SchedulingTenant;
  conversationId: string;
  now: Date;
}

export interface ToolDependencies {
  catalog: CatalogService;
  customers: CustomerService;
  businessHours: BusinessHoursService;
  appointments: AppointmentService;
  conversations: ConversationService;
}

type ToolResult = Record<string, unknown> & { ok: boolean };

function failure(error: string, message: string): ToolResult {
  return { ok: false, error, message };
}

const PRICE_FORMAT = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const LOCATION_TYPE_LABELS: Record<LocationDto['type'], string> = {
  clinic: 'clínica / estabelecimento',
  home_visit: 'atendimento domiciliar',
  other: 'outro',
};

function describeService(service: ServiceDto) {
  return {
    service_id: service.id,
    name: service.name,
    description: service.description,
    duration_minutes: service.durationMinutes,
    price: PRICE_FORMAT.format(service.priceCents / 100),
    locations: service.locations
      .filter((location) => location.active)
      .map((location) => ({
        location_id: location.id,
        name: location.name,
        type: LOCATION_TYPE_LABELS[location.type],
        address: location.address,
      })),
  };
}

/** Up to `MAX_SLOTS_PER_DAY` per day, spread over the period, capped in total. */
function pickSlots(slots: Slot[], timeZone: string): Slot[] {
  const perDay = new Map<string, Slot[]>();
  for (const slot of slots) {
    const day = zonedParts(slot.startsAt, timeZone).localDate;
    const list = perDay.get(day) ?? [];
    list.push(slot);
    perDay.set(day, list);
  }
  const picked: Slot[] = [];
  for (const daySlots of perDay.values()) {
    const step = Math.max(1, Math.ceil(daySlots.length / MAX_SLOTS_PER_DAY));
    for (
      let index = 0;
      index < daySlots.length && picked.length < MAX_SLOTS_RETURNED;
      index += step
    ) {
      const slot = daySlots[index];
      if (slot) {
        picked.push(slot);
      }
    }
  }
  return picked;
}

export function createToolExecutor(dependencies: ToolDependencies, context: ToolContext) {
  const { tenant, conversationId } = context;
  const today = zonedParts(context.now, tenant.timezone).localDate;

  async function findActiveService(serviceId: string): Promise<ServiceDto | null> {
    if (!uuidSchema.safeParse(serviceId).success) {
      return null;
    }
    const services = await dependencies.catalog.listServices(tenant.id, { activeOnly: true });
    return services.find((service) => service.id === serviceId) ?? null;
  }

  const handlers: {
    [K in ToolName]: (args: z.output<(typeof TOOL_SCHEMAS)[K]>) => Promise<ToolResult>;
  } = {
    async get_services() {
      const [services, hours] = await Promise.all([
        dependencies.catalog.listServices(tenant.id, { activeOnly: true }),
        dependencies.businessHours.getIntervals(tenant.id),
      ]);
      const bookable = services.filter((service) => service.locations.some((l) => l.active));
      return {
        ok: true,
        timezone: tenant.timezone,
        services: bookable.map(describeService),
        business_hours: WEEKDAY_NAMES_PT.map((day, weekday) => {
          const intervals = hours.filter((interval) => interval.weekday === weekday);
          return {
            day,
            hours:
              intervals.length === 0
                ? 'fechado'
                : intervals
                    .map(
                      (interval) =>
                        `${formatMinuteOfDay(interval.startMinute)}–${formatMinuteOfDay(interval.endMinute)}`,
                    )
                    .join(', '),
          };
        }),
      };
    },

    async get_service_details({ service_id }) {
      const service = await findActiveService(service_id);
      if (!service) {
        return failure('SERVICE_NOT_FOUND', 'Serviço não encontrado. Consulte get_services.');
      }
      return { ok: true, service: describeService(service) };
    },

    async get_available_slots({ service_id, location_id, date_from, date_to }) {
      if (!isValidLocalDate(date_from) || (date_to !== null && !isValidLocalDate(date_to))) {
        return failure('INVALID_DATE', 'Use datas no formato AAAA-MM-DD.');
      }
      if (!uuidSchema.safeParse(service_id).success || !uuidSchema.safeParse(location_id).success) {
        return failure(
          'SERVICE_NOT_AVAILABLE',
          'Serviço ou local inválido. Consulte get_services.',
        );
      }
      const from = daysBetween(today, date_from) < 0 ? today : date_from;
      let to = date_to === null || daysBetween(from, date_to) < 0 ? from : date_to;
      if (daysBetween(from, to) >= ASSISTANT_SLOT_RANGE_DAYS) {
        to = addDays(from, ASSISTANT_SLOT_RANGE_DAYS - 1);
      }

      const query = { serviceId: service_id, locationId: location_id };
      let result;
      try {
        result = await dependencies.appointments.getSlots(
          tenant,
          { ...query, from, to },
          context.now,
        );
      } catch (error) {
        if (error instanceof AppError && error.statusCode === 400) {
          return failure(
            'SERVICE_NOT_AVAILABLE',
            'Este serviço não está disponível neste local. Consulte get_services.',
          );
        }
        throw error;
      }

      let slots = result.slots;
      let searchedUntil = to;
      let alternatives = false;
      if (slots.length === 0) {
        const altFrom = addDays(to, 1);
        const altTo = addDays(altFrom, ALTERNATIVE_SEARCH_DAYS - 1);
        const next = await dependencies.appointments.getSlots(
          tenant,
          { ...query, from: altFrom, to: altTo },
          context.now,
        );
        slots = next.slots;
        searchedUntil = altTo;
        alternatives = slots.length > 0;
      }

      const picked = pickSlots(slots, tenant.timezone);
      await dependencies.conversations.recordOfferedSlots(
        tenant.id,
        conversationId,
        picked.map((slot) => ({
          serviceId: result.offering.service.id,
          locationId: result.offering.location.id,
          startsAt: slot.startsAt.toISOString(),
        })),
      );

      return {
        ok: true,
        service: result.offering.service.name,
        location: result.offering.location.name,
        duration_minutes: result.offering.service.durationMinutes,
        searched_from: from,
        searched_until: searchedUntil,
        requested_period_full: alternatives,
        total_available: slots.length,
        slots: picked.map((slot) => ({
          starts_at: toZonedIso(slot.startsAt, tenant.timezone),
          when: describeLocalDateTime(slot.startsAt, tenant.timezone),
        })),
        note:
          picked.length === 0
            ? 'Nenhum horário disponível neste período. Ofereça encaminhar para a equipe ou outro período.'
            : alternatives
              ? 'Não havia horários no período pedido; estes são os próximos disponíveis.'
              : picked.length < slots.length
                ? 'Há mais horários; peça um dia ou turno específico se nenhum servir.'
                : undefined,
      };
    },

    async find_or_create_customer({ full_name, phone, email }) {
      const fullName = full_name.trim().replace(/\s+/g, ' ');
      if (fullName.length < 2 || fullName.length > 120) {
        return failure('INVALID_NAME', 'Peça o nome completo do cliente.');
      }
      const normalizedPhone = normalizePhone(phone);
      if (!normalizedPhone) {
        return failure('INVALID_PHONE', 'Telefone inválido. Peça o número com DDD.');
      }
      let normalizedEmail: string | null = null;
      if (email !== null && email.trim() !== '') {
        const parsed = z.email().safeParse(email.trim().toLowerCase());
        if (!parsed.success) {
          return failure('INVALID_EMAIL', 'E-mail inválido. Peça novamente ou siga sem e-mail.');
        }
        normalizedEmail = parsed.data;
      }
      const customer = await dependencies.customers.findOrCreateByPhone(tenant.id, {
        fullName,
        phone: normalizedPhone,
        email: normalizedEmail,
      });
      await dependencies.conversations.linkCustomer(tenant.id, conversationId, customer.id);
      return { ok: true, message: 'Cliente identificado para este atendimento.' };
    },

    async create_appointment({ service_id, location_id, starts_at, customer_confirmed }) {
      if (!customer_confirmed) {
        return failure(
          'CONFIRMATION_REQUIRED',
          'Resuma o agendamento e peça a confirmação explícita do cliente antes de agendar.',
        );
      }
      const state = await dependencies.conversations.getState(tenant.id, conversationId);
      if (!state.customerId) {
        return failure(
          'CUSTOMER_REQUIRED',
          'Colete nome e telefone e chame find_or_create_customer antes de agendar.',
        );
      }
      const startsAt = new Date(starts_at);
      if (Number.isNaN(startsAt.getTime())) {
        return failure('SLOT_NOT_OFFERED', 'Use exatamente um starts_at retornado pela consulta.');
      }
      const offered = state.offeredSlots.some(
        (slot) =>
          slot.serviceId === service_id &&
          slot.locationId === location_id &&
          new Date(slot.startsAt).getTime() === startsAt.getTime(),
      );
      if (!offered) {
        return failure(
          'SLOT_NOT_OFFERED',
          'Este horário não foi oferecido nesta conversa. Consulte get_available_slots.',
        );
      }
      const bookings = await dependencies.conversations.countActiveBookings(
        tenant.id,
        conversationId,
      );
      if (bookings >= MAX_BOOKINGS_PER_CONVERSATION) {
        return failure(
          'BOOKING_LIMIT',
          'Limite de agendamentos por conversa atingido. Encaminhe para a equipe.',
        );
      }

      try {
        const appointment = await dependencies.appointments.create(
          tenant,
          {
            customerId: state.customerId,
            serviceId: service_id,
            locationId: location_id,
            startsAt,
            notes: null,
            status: 'confirmed',
          },
          { source: 'AI_ASSISTANT', conversationId, now: context.now },
        );
        const start = new Date(appointment.startsAt);
        return {
          ok: true,
          appointment: {
            appointment_id: appointment.id,
            service: appointment.service.name,
            location: appointment.location.name,
            starts_at: toZonedIso(start, tenant.timezone),
            when: describeLocalDateTime(start, tenant.timezone),
            price: PRICE_FORMAT.format(appointment.service.priceCents / 100),
            status: 'confirmado',
          },
        };
      } catch (error) {
        if (error instanceof AppError && error.code === 'SLOT_UNAVAILABLE') {
          return failure(
            'SLOT_UNAVAILABLE',
            'O horário acabou de ser ocupado. Avise o cliente e consulte novos horários.',
          );
        }
        if (error instanceof AppError && error.statusCode < 500) {
          return failure(
            error.code,
            'Não foi possível agendar este horário. Consulte novos horários.',
          );
        }
        throw error;
      }
    },

    async request_human_handoff({ reason }) {
      const trimmed = reason.trim() || 'Solicitado pelo assistente';
      await dependencies.conversations.requestHandoff(tenant.id, conversationId, trimmed);
      return {
        ok: true,
        message: 'Conversa encaminhada. Informe ao cliente que a equipe vai responder em breve.',
      };
    },
  };

  /** Runs one tool call. Never throws: failures become structured results for the model. */
  async function run(name: string, rawArguments: string): Promise<ToolResult> {
    if (!(name in TOOL_SCHEMAS)) {
      return failure('UNKNOWN_TOOL', `Ferramenta desconhecida: ${name}.`);
    }
    const toolName = name as ToolName;
    let json: unknown;
    try {
      json = JSON.parse(rawArguments);
    } catch {
      return failure('INVALID_ARGUMENTS', 'Argumentos em JSON inválido.');
    }
    const parsed = TOOL_SCHEMAS[toolName].safeParse(json);
    if (!parsed.success) {
      return failure('INVALID_ARGUMENTS', 'Argumentos inválidos para a ferramenta.');
    }
    try {
      const handler = handlers[toolName] as (args: unknown) => Promise<ToolResult>;
      return await handler(parsed.data);
    } catch (error) {
      // Error messages may echo customer input, so only the error type is logged.
      logger.error('Assistant tool failed', {
        tool: toolName,
        type: error instanceof Error ? error.name : typeof error,
        code: (error as { code?: unknown } | null)?.code,
      });
      return failure(
        'INTERNAL_ERROR',
        'Erro interno. Peça desculpas e ofereça encaminhar para a equipe.',
      );
    }
  }

  return { run };
}

export type ToolExecutor = ReturnType<typeof createToolExecutor>;
