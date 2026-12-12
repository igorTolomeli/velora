import type { StatusTone } from '../../components/StatusBadge';

export interface Customer {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerDetail extends Customer {
  appointments: Appointment[];
}

export type LocationType = 'clinic' | 'home_visit' | 'other';

export const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  clinic: 'Clínica / estabelecimento',
  home_visit: 'Atendimento domiciliar',
  other: 'Outro',
};

export interface Location {
  id: string;
  name: string;
  address: string | null;
  type: LocationType;
  active: boolean;
}

export interface Service {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  priceCents: number;
  active: boolean;
  locations: Location[];
}

export interface BusinessHoursInterval {
  weekday: number;
  start: string;
  end: string;
}

export interface BusinessHours {
  timezone: string;
  intervals: BusinessHoursInterval[];
}

export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export const APPOINTMENT_STATUS_META: Record<
  AppointmentStatus,
  { label: string; tone: StatusTone }
> = {
  pending: { label: 'Pendente', tone: 'warning' },
  confirmed: { label: 'Confirmado', tone: 'success' },
  completed: { label: 'Concluído', tone: 'info' },
  cancelled: { label: 'Cancelado', tone: 'neutral' },
};

export interface Appointment {
  id: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  source: 'staff' | 'ai_assistant';
  notes: string | null;
  conversationId: string | null;
  createdAt: string;
  customer: { id: string; fullName: string; phone: string };
  service: { id: string; name: string; durationMinutes: number; priceCents: number };
  location: { id: string; name: string; type: LocationType };
}

export interface Slot {
  startsAt: string;
  endsAt: string;
  localStart: string;
  localDate: string;
  localTime: string;
}

export type SeriesOccurrenceStatus = 'available' | 'conflict' | 'outside_hours' | 'past';

export const SERIES_STATUS_META: Record<
  SeriesOccurrenceStatus,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  available: { label: 'Livre', tone: 'success' },
  conflict: { label: 'Ocupado', tone: 'danger' },
  outside_hours: { label: 'Fora do horário de atendimento', tone: 'warning' },
  past: { label: 'Já passou', tone: 'neutral' },
};

export interface SeriesOccurrence {
  startsAt: string;
  endsAt: string;
  localDate: string;
  localTime: string;
  status: SeriesOccurrenceStatus;
}

export interface SkippedOccurrence {
  startsAt: string;
  code: string;
}

export type ActivityKind =
  'appointment_booked' | 'appointment_cancelled' | 'customer_created' | 'handoff_requested';

export interface DashboardActivity {
  id: string;
  kind: ActivityKind;
  occurredAt: string;
  customerName: string | null;
  serviceName: string | null;
  startsAt: string | null;
  bookedByAssistant: boolean;
}

export interface DashboardSummary {
  timezone: string;
  metrics: {
    totalCustomers: number;
    appointmentsToday: number;
    upcomingWeek: number;
    appointmentsThisMonth: number;
    assistantBookingsThisMonth: number;
    pendingHandoffs: number;
  };
  upcoming: Appointment[];
  recentActivity: DashboardActivity[];
}

export type ConversationStatus = 'open' | 'handoff' | 'closed';

export interface Conversation {
  id: string;
  title: string;
  channel: 'simulator' | 'whatsapp';
  status: ConversationStatus;
  handoffReason: string | null;
  customer: { id: string; fullName: string } | null;
  lastMessageAt: string;
  preview: string | null;
}

export interface ConversationMessage {
  id: string;
  role: 'customer' | 'assistant' | 'event';
  content: string;
  createdAt: string;
  event?:
    | { type: 'appointment_created'; appointmentId: string; startsAt: string }
    | { type: 'handoff_requested' };
}

export interface AssistantStatus {
  configured: boolean;
  model: string | null;
}
