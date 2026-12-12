import type { Prisma } from '../../generated/prisma/client.js';
import type {
  AppointmentSource as AppointmentSourceDb,
  AppointmentStatus as AppointmentStatusDb,
} from '../../generated/prisma/enums.js';
import { fromLocationTypeDb, type LocationType } from '../catalog/catalog.types.js';

export const APPOINTMENT_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export type AppointmentSource = 'staff' | 'ai_assistant';

const STATUS_TO_DB: Record<AppointmentStatus, AppointmentStatusDb> = {
  pending: 'PENDING',
  confirmed: 'CONFIRMED',
  completed: 'COMPLETED',
  cancelled: 'CANCELLED',
};

const STATUS_FROM_DB: Record<AppointmentStatusDb, AppointmentStatus> = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

const SOURCE_FROM_DB: Record<AppointmentSourceDb, AppointmentSource> = {
  STAFF: 'staff',
  AI_ASSISTANT: 'ai_assistant',
};

export function toAppointmentStatusDb(status: AppointmentStatus): AppointmentStatusDb {
  return STATUS_TO_DB[status];
}

export function fromAppointmentStatusDb(status: AppointmentStatusDb): AppointmentStatus {
  return STATUS_FROM_DB[status];
}

export const APPOINTMENT_SUMMARY_SELECT = {
  id: true,
  startsAt: true,
  endsAt: true,
  status: true,
  source: true,
  notes: true,
  conversationId: true,
  createdAt: true,
  customer: { select: { id: true, fullName: true, phone: true } },
  service: { select: { id: true, name: true, durationMinutes: true, priceCents: true } },
  location: { select: { id: true, name: true, type: true } },
} as const satisfies Prisma.AppointmentSelect;

type AppointmentRow = Prisma.AppointmentGetPayload<{ select: typeof APPOINTMENT_SUMMARY_SELECT }>;

export interface AppointmentSummary {
  id: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  source: AppointmentSource;
  notes: string | null;
  conversationId: string | null;
  createdAt: string;
  customer: { id: string; fullName: string; phone: string };
  service: { id: string; name: string; durationMinutes: number; priceCents: number };
  location: { id: string; name: string; type: LocationType };
}

export function toAppointmentSummary(row: AppointmentRow): AppointmentSummary {
  return {
    id: row.id,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    status: fromAppointmentStatusDb(row.status),
    source: SOURCE_FROM_DB[row.source],
    notes: row.notes,
    conversationId: row.conversationId,
    createdAt: row.createdAt.toISOString(),
    customer: row.customer,
    service: row.service,
    location: { ...row.location, type: fromLocationTypeDb(row.location.type) },
  };
}
