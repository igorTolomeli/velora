import {
  Activity as ActivityIcon,
  CalendarPlus,
  CalendarX,
  UserPlus,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { Card } from '../../../components/Card';
import { EmptyState } from '../../../components/EmptyState';
import { formatDateTime } from '../../../shared/datetime';
import { formatTimeSince } from '../../../shared/format';
import { toneClassName, type AccentTone } from '../../../shared/tones';
import type { ActivityKind, DashboardActivity } from '../../business/business.types';
import styles from './RecentActivity.module.css';

const KIND_META: Record<ActivityKind, { title: string; tone: AccentTone; icon: LucideIcon }> = {
  appointment_booked: { title: 'Novo agendamento', tone: 'primary', icon: CalendarPlus },
  appointment_cancelled: { title: 'Agendamento cancelado', tone: 'warning', icon: CalendarX },
  customer_created: { title: 'Novo cliente', tone: 'info', icon: UserPlus },
  handoff_requested: { title: 'Atendimento para a equipe', tone: 'warning', icon: UsersRound },
};

function describe(activity: DashboardActivity, timezone: string): string {
  const customer = activity.customerName ?? 'Cliente';
  const when = activity.startsAt ? ` para ${formatDateTime(activity.startsAt, timezone)}` : '';
  switch (activity.kind) {
    case 'appointment_booked':
      return `${customer} · ${activity.serviceName ?? 'serviço'}${when}${activity.bookedByAssistant ? ' (pelo assistente de IA)' : ''}.`;
    case 'appointment_cancelled':
      return `${customer} · ${activity.serviceName ?? 'serviço'}${when}.`;
    case 'customer_created':
      return `${customer} foi cadastrado.`;
    case 'handoff_requested':
      return `${activity.customerName ?? 'Um cliente'} precisa de atendimento humano.`;
  }
}

interface RecentActivityProps {
  activities: readonly DashboardActivity[];
  timezone: string;
}

export function RecentActivity({ activities, timezone }: RecentActivityProps) {
  return (
    <Card title="Atividade recente">
      {activities.length === 0 ? (
        <EmptyState
          compact
          icon={ActivityIcon}
          title="Nenhuma atividade ainda"
          description="Cadastros, agendamentos e transferências aparecem aqui."
        />
      ) : (
        <ol className={styles.timeline}>
          {activities.map((activity) => {
            const meta = KIND_META[activity.kind];
            const Icon = meta.icon;
            return (
              <li key={activity.id} className={`${styles.item} ${toneClassName(meta.tone)}`}>
                <span className={`tone-tile ${styles.icon}`} aria-hidden="true">
                  <Icon size={18} />
                </span>
                <div className={styles.body}>
                  <div className={styles.titleRow}>
                    <p className={styles.title}>{meta.title}</p>
                    <span className={styles.time}>{formatTimeSince(activity.occurredAt)}</span>
                  </div>
                  <p className={styles.description}>{describe(activity, timezone)}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
