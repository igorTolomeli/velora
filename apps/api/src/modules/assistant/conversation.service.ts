import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import type {
  ConversationStatus as ConversationStatusDb,
  MessageRole,
} from '../../generated/prisma/enums.js';
import { ConflictError, NotFoundError } from '../../shared/errors/app-error.js';
import type { ToolCall } from './chat-model.js';

export type ConversationStatus = 'open' | 'handoff' | 'closed';

const STATUS_FROM_DB: Record<ConversationStatusDb, ConversationStatus> = {
  OPEN: 'open',
  HANDOFF: 'handoff',
  CLOSED: 'closed',
};

/** Slots shown to the customer; a booking through the assistant must match one of them. */
export interface OfferedSlot {
  serviceId: string;
  locationId: string;
  startsAt: string;
}

const MAX_OFFERED_SLOTS = 60;
const LIST_LIMIT = 50;
const PREVIEW_LENGTH = 90;
export const MAX_STORED_CONTENT = 8000;

export type MessageEvent =
  | { type: 'appointment_created'; appointmentId: string; startsAt: string }
  | { type: 'handoff_requested' };

export interface MessageDto {
  id: string;
  role: 'customer' | 'assistant' | 'event';
  content: string;
  createdAt: string;
  event?: MessageEvent;
}

export interface ConversationDto {
  id: string;
  title: string;
  channel: 'simulator' | 'whatsapp';
  status: ConversationStatus;
  handoffReason: string | null;
  customer: { id: string; fullName: string } | null;
  lastMessageAt: string;
  preview: string | null;
}

const CONVERSATION_SELECT = {
  id: true,
  title: true,
  channel: true,
  status: true,
  handoffReason: true,
  lastMessageAt: true,
  customer: { select: { id: true, fullName: true } },
  messages: {
    where: { role: { in: ['CUSTOMER', 'ASSISTANT'] }, content: { not: '' } },
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { content: true },
  },
} as const satisfies Prisma.ConversationSelect;

type ConversationRow = Prisma.ConversationGetPayload<{ select: typeof CONVERSATION_SELECT }>;

export interface StoredMessage {
  id: string;
  role: MessageRole;
  content: string;
  toolCalls: Prisma.JsonValue;
  toolCallId: string | null;
  toolName: string | null;
  createdAt: Date;
}

const MESSAGE_SELECT = {
  id: true,
  role: true,
  content: true,
  toolCalls: true,
  toolCallId: true,
  toolName: true,
  createdAt: true,
} as const satisfies Prisma.ConversationMessageSelect;

export type NewMessage =
  | { role: 'CUSTOMER'; content: string }
  | { role: 'ASSISTANT'; content: string; toolCalls?: ToolCall[] }
  | { role: 'TOOL'; content: string; toolCallId: string; toolName: string };

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function toConversationDto(row: ConversationRow): ConversationDto {
  const last = row.messages[0]?.content;
  return {
    id: row.id,
    title: row.title,
    channel: row.channel === 'WHATSAPP' ? 'whatsapp' : 'simulator',
    status: STATUS_FROM_DB[row.status],
    handoffReason: row.handoffReason,
    customer: row.customer,
    lastMessageAt: row.lastMessageAt.toISOString(),
    preview: last ? truncate(last, PREVIEW_LENGTH) : null,
  };
}

function parseJson(value: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed !== null && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** What the inbox shows. Tool traffic is hidden except bookings and handoffs. */
export function toVisibleMessage(row: StoredMessage): MessageDto | null {
  const base = { id: row.id, createdAt: row.createdAt.toISOString() };
  if (row.role === 'CUSTOMER') {
    return { ...base, role: 'customer', content: row.content };
  }
  if (row.role === 'ASSISTANT') {
    return row.content.trim() === '' ? null : { ...base, role: 'assistant', content: row.content };
  }
  const result = parseJson(row.content);
  if (result?.ok !== true) {
    return null;
  }
  if (row.toolName === 'create_appointment') {
    const appointment = result.appointment as
      { appointment_id?: unknown; when?: unknown; starts_at?: unknown } | undefined;
    if (typeof appointment?.appointment_id !== 'string') {
      return null;
    }
    return {
      ...base,
      role: 'event',
      content: `Agendamento criado: ${String(appointment.when ?? '')}`.trim(),
      event: {
        type: 'appointment_created',
        appointmentId: appointment.appointment_id,
        startsAt: String(appointment.starts_at ?? ''),
      },
    };
  }
  if (row.toolName === 'request_human_handoff') {
    return {
      ...base,
      role: 'event',
      content: 'Atendimento encaminhado para a equipe',
      event: { type: 'handoff_requested' },
    };
  }
  return null;
}

export function parseOfferedSlots(value: Prisma.JsonValue): OfferedSlot[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      return [];
    }
    const { serviceId, locationId, startsAt } = item as Record<string, unknown>;
    return typeof serviceId === 'string' &&
      typeof locationId === 'string' &&
      typeof startsAt === 'string'
      ? [{ serviceId, locationId, startsAt }]
      : [];
  });
}

export interface ConversationState {
  id: string;
  status: ConversationStatusDb;
  customerId: string | null;
  offeredSlots: OfferedSlot[];
}

export function createConversationService(prisma: PrismaClient) {
  async function list(organizationId: string): Promise<ConversationDto[]> {
    const rows = await prisma.conversation.findMany({
      where: { organizationId },
      select: CONVERSATION_SELECT,
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
      take: LIST_LIMIT,
    });
    return rows.map(toConversationDto);
  }

  async function getDto(organizationId: string, id: string): Promise<ConversationDto> {
    const row = await prisma.conversation.findUnique({
      where: { organizationId_id: { organizationId, id } },
      select: CONVERSATION_SELECT,
    });
    if (!row) {
      throw new NotFoundError('Conversation not found.');
    }
    return toConversationDto(row);
  }

  async function create(organizationId: string): Promise<ConversationDto> {
    const count = await prisma.conversation.count({ where: { organizationId } });
    const row = await prisma.conversation.create({
      data: { organizationId, channel: 'SIMULATOR', title: `Simulação ${count + 1}` },
      select: CONVERSATION_SELECT,
    });
    return toConversationDto(row);
  }

  async function getState(organizationId: string, id: string): Promise<ConversationState> {
    const row = await prisma.conversation.findUnique({
      where: { organizationId_id: { organizationId, id } },
      select: { id: true, status: true, customerId: true, offeredSlots: true },
    });
    if (!row) {
      throw new NotFoundError('Conversation not found.');
    }
    return { ...row, offeredSlots: parseOfferedSlots(row.offeredSlots) };
  }

  async function visibleMessages(organizationId: string, id: string): Promise<MessageDto[]> {
    const rows = await prisma.conversationMessage.findMany({
      where: { organizationId, conversationId: id },
      select: MESSAGE_SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.flatMap((row) => toVisibleMessage(row) ?? []);
  }

  /** Most recent messages, oldest first, for replaying the dialogue to the model. */
  async function recentMessages(
    organizationId: string,
    id: string,
    limit: number,
  ): Promise<StoredMessage[]> {
    const rows = await prisma.conversationMessage.findMany({
      where: { organizationId, conversationId: id },
      select: MESSAGE_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.reverse();
  }

  async function append(
    organizationId: string,
    conversationId: string,
    message: NewMessage,
  ): Promise<StoredMessage> {
    const [row] = await prisma.$transaction([
      prisma.conversationMessage.create({
        data: {
          organizationId,
          conversationId,
          role: message.role,
          content: truncate(message.content, MAX_STORED_CONTENT),
          ...(message.role === 'ASSISTANT' && message.toolCalls && message.toolCalls.length > 0
            ? { toolCalls: message.toolCalls as unknown as Prisma.InputJsonValue }
            : {}),
          ...(message.role === 'TOOL'
            ? { toolCallId: message.toolCallId, toolName: message.toolName }
            : {}),
        },
        select: MESSAGE_SELECT,
      }),
      prisma.conversation.update({
        where: { organizationId_id: { organizationId, id: conversationId } },
        data: { lastMessageAt: new Date() },
        select: { id: true },
      }),
    ]);
    return row;
  }

  async function linkCustomer(
    organizationId: string,
    conversationId: string,
    customerId: string,
  ): Promise<void> {
    await prisma.conversation.update({
      where: { organizationId_id: { organizationId, id: conversationId } },
      data: { customerId },
    });
  }

  async function recordOfferedSlots(
    organizationId: string,
    conversationId: string,
    slots: OfferedSlot[],
  ): Promise<void> {
    const state = await getState(organizationId, conversationId);
    const merged = [...state.offeredSlots, ...slots].slice(-MAX_OFFERED_SLOTS);
    await prisma.conversation.update({
      where: { organizationId_id: { organizationId, id: conversationId } },
      data: { offeredSlots: merged as unknown as Prisma.InputJsonValue },
    });
  }

  async function requestHandoff(
    organizationId: string,
    conversationId: string,
    reason: string,
  ): Promise<void> {
    await prisma.conversation.update({
      where: { organizationId_id: { organizationId, id: conversationId } },
      data: { status: 'HANDOFF', handoffReason: truncate(reason, 300) },
    });
  }

  /** The team hands the conversation back to the assistant. */
  async function resume(organizationId: string, conversationId: string): Promise<ConversationDto> {
    const state = await getState(organizationId, conversationId);
    if (state.status === 'CLOSED') {
      throw new ConflictError('CONVERSATION_CLOSED', 'This conversation is closed.');
    }
    await prisma.conversation.update({
      where: { organizationId_id: { organizationId, id: conversationId } },
      data: { status: 'OPEN', handoffReason: null },
    });
    return getDto(organizationId, conversationId);
  }

  async function countActiveBookings(organizationId: string, conversationId: string) {
    return prisma.appointment.count({
      where: { organizationId, conversationId, status: { not: 'CANCELLED' } },
    });
  }

  return {
    list,
    getDto,
    create,
    getState,
    visibleMessages,
    recentMessages,
    append,
    linkCustomer,
    recordOfferedSlots,
    requestHandoff,
    resume,
    countActiveBookings,
  };
}

export type ConversationService = ReturnType<typeof createConversationService>;
