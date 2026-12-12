import { z } from 'zod';
import { daysBetween, isValidLocalDate, parseTimeOfDay } from '../../shared/time/zoned-time.js';
import { APPOINTMENT_STATUSES } from './appointment.mapper.js';
import { MAX_SLOT_RANGE_DAYS } from './availability.js';
import { MAX_SERIES_MONTHS, MAX_SERIES_OCCURRENCES } from './recurrence.js';

export const MAX_INTERVALS_PER_DAY = 4;
export const MAX_AGENDA_RANGE_DAYS = 62;

const localDateSchema = z.string().refine(isValidLocalDate, 'Use uma data no formato AAAA-MM-DD.');

/** An ISO 8601 instant with an explicit offset, at whole-minute precision. */
export const instantSchema = z.iso
  .datetime({ offset: true, message: 'Use data e hora ISO 8601 com fuso horário.' })
  .transform((value) => new Date(value))
  .refine(
    (date) => date.getUTCSeconds() === 0 && date.getUTCMilliseconds() === 0,
    'O horário deve ser em minutos inteiros.',
  );

const intervalSchema = z.strictObject({
  weekday: z.number().int().min(0).max(6),
  start: z.string(),
  end: z.string(),
});

export const businessHoursSchema = z
  .strictObject({ intervals: z.array(intervalSchema).max(7 * MAX_INTERVALS_PER_DAY) })
  .transform((input, context) => {
    const parsed = input.intervals.map((interval, index) => {
      const startMinute = parseTimeOfDay(interval.start);
      const endMinute = parseTimeOfDay(interval.end);
      if (startMinute === null || endMinute === null) {
        context.addIssue({
          code: 'custom',
          path: ['intervals', index],
          message: 'Use horários no formato HH:MM.',
        });
      } else if (startMinute % 5 !== 0 || endMinute % 5 !== 0) {
        context.addIssue({
          code: 'custom',
          path: ['intervals', index],
          message: 'Use horários em múltiplos de 5 minutos.',
        });
      } else if (endMinute <= startMinute) {
        context.addIssue({
          code: 'custom',
          path: ['intervals', index],
          message: 'O horário final deve ser depois do inicial.',
        });
      }
      return {
        weekday: interval.weekday,
        startMinute: startMinute ?? 0,
        endMinute: endMinute ?? 0,
      };
    });

    for (let weekday = 0; weekday < 7; weekday += 1) {
      const day = parsed
        .filter((interval) => interval.weekday === weekday)
        .sort((a, b) => a.startMinute - b.startMinute);
      if (day.length > MAX_INTERVALS_PER_DAY) {
        context.addIssue({
          code: 'custom',
          path: ['intervals'],
          message: `Use no máximo ${MAX_INTERVALS_PER_DAY} intervalos por dia.`,
        });
      }
      for (let index = 1; index < day.length; index += 1) {
        const previous = day[index - 1];
        const current = day[index];
        if (previous && current && current.startMinute < previous.endMinute) {
          context.addIssue({
            code: 'custom',
            path: ['intervals'],
            message: 'Há intervalos sobrepostos no mesmo dia.',
          });
        }
      }
    }
    return parsed;
  });

export const slotQuerySchema = z
  .object({
    serviceId: z.uuid('Serviço inválido.'),
    locationId: z.uuid('Local inválido.'),
    from: localDateSchema,
    to: localDateSchema.optional(),
  })
  .transform((input) => ({ ...input, to: input.to ?? input.from }))
  .refine((input) => daysBetween(input.from, input.to) >= 0, {
    path: ['to'],
    message: 'A data final deve ser igual ou posterior à inicial.',
  })
  .refine((input) => daysBetween(input.from, input.to) < MAX_SLOT_RANGE_DAYS, {
    path: ['to'],
    message: `Consulte no máximo ${MAX_SLOT_RANGE_DAYS} dias por vez.`,
  });

const notesSchema = z
  .string()
  .trim()
  .max(1000, 'As observações devem ter no máximo 1000 caracteres.')
  .transform((value) => (value === '' ? null : value))
  .nullable();

export const createAppointmentSchema = z.strictObject({
  customerId: z.uuid('Cliente inválido.'),
  serviceId: z.uuid('Serviço inválido.'),
  locationId: z.uuid('Local inválido.'),
  startsAt: instantSchema,
  notes: notesSchema.optional().default(null),
  status: z.enum(['pending', 'confirmed']).optional().default('confirmed'),
});

const timeOfDaySchema = z.string().transform((value, context) => {
  const minute = parseTimeOfDay(value);
  if (minute === null || minute >= 24 * 60) {
    context.addIssue({ code: 'custom', message: 'Use um horário no formato HH:MM.' });
    return z.NEVER;
  }
  return minute;
});

export const seriesPreviewSchema = z
  .strictObject({
    serviceId: z.uuid('Serviço inválido.'),
    locationId: z.uuid('Local inválido.'),
    startDate: localDateSchema,
    time: timeOfDaySchema,
    weekdays: z
      .array(z.number().int().min(0).max(6))
      .min(1, 'Escolha ao menos um dia da semana.')
      .max(7)
      .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
    sessionsPerMonth: z.number().int().min(1).max(31).nullable().optional().default(null),
    months: z.number().int().min(1).max(MAX_SERIES_MONTHS).nullable().optional().default(null),
    sessions: z
      .number()
      .int()
      .min(1)
      .max(MAX_SERIES_OCCURRENCES)
      .nullable()
      .optional()
      .default(null),
  })
  .refine((input) => input.months !== null || input.sessions !== null, {
    path: ['months'],
    message: 'Informe por quantos meses ou quantas sessões.',
  });

export const createSeriesSchema = z
  .strictObject({
    customerId: z.uuid('Cliente inválido.'),
    serviceId: z.uuid('Serviço inválido.'),
    locationId: z.uuid('Local inválido.'),
    occurrences: z
      .array(instantSchema)
      .min(1, 'Escolha ao menos uma data.')
      .max(MAX_SERIES_OCCURRENCES, `Agende no máximo ${MAX_SERIES_OCCURRENCES} sessões por vez.`),
    notes: notesSchema.optional().default(null),
    status: z.enum(['pending', 'confirmed']).optional().default('confirmed'),
  })
  .refine(
    (input) =>
      new Set(input.occurrences.map((date) => date.getTime())).size === input.occurrences.length,
    { path: ['occurrences'], message: 'Há datas repetidas na série.' },
  );

export const updateAppointmentSchema = z
  .strictObject({
    startsAt: instantSchema.optional(),
    locationId: z.uuid('Local inválido.').optional(),
    notes: notesSchema.optional(),
    status: z.enum(APPOINTMENT_STATUSES).optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const listAppointmentsSchema = z
  .object({
    from: instantSchema,
    to: instantSchema,
    status: z.enum(APPOINTMENT_STATUSES).optional(),
    customerId: z.uuid().optional(),
  })
  .refine((input) => input.to > input.from, {
    path: ['to'],
    message: 'O fim do período deve ser depois do início.',
  })
  .refine(
    (input) =>
      input.to.getTime() - input.from.getTime() <= MAX_AGENDA_RANGE_DAYS * 24 * 60 * 60 * 1000,
    { path: ['to'], message: `Consulte no máximo ${MAX_AGENDA_RANGE_DAYS} dias por vez.` },
  );

export type CreateAppointmentInput = z.output<typeof createAppointmentSchema>;
export type UpdateAppointmentInput = z.output<typeof updateAppointmentSchema>;
export type ListAppointmentsInput = z.output<typeof listAppointmentsSchema>;
export type SlotQueryInput = z.output<typeof slotQuerySchema>;
export type SeriesPreviewInput = z.output<typeof seriesPreviewSchema>;
export type CreateSeriesInput = z.output<typeof createSeriesSchema>;
