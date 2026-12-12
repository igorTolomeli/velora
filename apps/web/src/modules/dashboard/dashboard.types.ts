import type { LucideIcon } from 'lucide-react';
import type { AccentTone } from '../../shared/tones';

export type MetricFormat = 'integer' | 'currency' | 'rating';

export interface Metric {
  id: string;
  label: string;
  value: number;
  format: MetricFormat;
  /** Only shown when there is a real previous period to compare against. */
  trend?: {
    direction: 'up' | 'down';
    label: string;
  };
  caption?: string;
  tone: AccentTone;
  icon: LucideIcon;
  series?: readonly number[];
}

export interface MonthlyRevenue {
  month: string;
  monthLong: string;
  value: number;
}
