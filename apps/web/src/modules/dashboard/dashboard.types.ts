import type { LucideIcon } from 'lucide-react';
import type { StatusTone } from '../../components/StatusBadge';
import type { AccentTone } from '../../shared/tones';

export type MetricFormat = 'integer' | 'currency' | 'rating';

export interface Metric {
  id: string;
  label: string;
  value: number;
  format: MetricFormat;
  trend: {
    direction: 'up' | 'down';
    label: string;
  };
  tone: AccentTone;
  icon: LucideIcon;
  series: readonly number[];
}

export interface MonthlyRevenue {
  month: string;
  monthLong: string;
  value: number;
}

export type AppointmentStatus = 'confirmed' | 'pending' | 'rescheduled';

export const APPOINTMENT_STATUS: Record<AppointmentStatus, { label: string; tone: StatusTone }> = {
  confirmed: { label: 'Confirmado', tone: 'success' },
  pending: { label: 'Pendente', tone: 'warning' },
  rescheduled: { label: 'Reagendado', tone: 'info' },
};

export interface Appointment {
  id: string;
  customerName: string;
  serviceName: string;
  dayLabel: string;
  time: string;
  status: AppointmentStatus;
  tone: AccentTone;
}

export interface Activity {
  id: string;
  title: string;
  description: string;
  minutesAgo: number;
  tone: AccentTone;
  icon: LucideIcon;
}

export interface DateRangeOption {
  id: string;
  label: string;
}
