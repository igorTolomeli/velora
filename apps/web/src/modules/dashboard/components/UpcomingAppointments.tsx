import { ArrowRight, CalendarDays, ChevronRight, Clock } from 'lucide-react';
import { Avatar } from '../../../components/Avatar';
import { Card } from '../../../components/Card';
import { EmptyState } from '../../../components/EmptyState';
import { StatusBadge } from '../../../components/StatusBadge';
import { formatTime, relativeDayLabel } from '../../../shared/datetime';
import { APPOINTMENT_STATUS_META, type Appointment } from '../../business/business.types';
import styles from './UpcomingAppointments.module.css';

interface UpcomingAppointmentsProps {
  appointments: readonly Appointment[];
  timezone: string;
}

export function UpcomingAppointments({ appointments, timezone }: UpcomingAppointmentsProps) {
  return (
    <Card
      title="Próximos agendamentos"
      actions={
        <a href="#/agenda" className={styles.link}>
          Ver agenda
          <ArrowRight size={16} aria-hidden="true" />
        </a>
      }
    >
      {appointments.length === 0 ? (
        <EmptyState
          compact
          icon={CalendarDays}
          title="Nenhum agendamento futuro"
          description="Os próximos atendimentos aparecem aqui assim que forem marcados."
        />
      ) : (
        <ul className={styles.list}>
          {appointments.map((appointment) => {
            const status = APPOINTMENT_STATUS_META[appointment.status];
            return (
              <li key={appointment.id} className={styles.item}>
                <div className={styles.person}>
                  <Avatar name={appointment.customer.fullName} />
                  <div className={styles.personText}>
                    <p className={styles.name}>{appointment.customer.fullName}</p>
                    <p className={styles.service}>{appointment.service.name}</p>
                  </div>
                </div>
                <p className={styles.when}>
                  <span className={styles.whenPart}>
                    <CalendarDays size={16} aria-hidden="true" />
                    {relativeDayLabel(appointment.startsAt, timezone)}
                  </span>
                  <span className={styles.whenPart}>
                    <Clock size={16} aria-hidden="true" />
                    {formatTime(appointment.startsAt, timezone)}
                  </span>
                </p>
                <div className={styles.status}>
                  <StatusBadge tone={status.tone} label={status.label} withDot />
                </div>
                <a
                  href="#/agenda"
                  className={`icon-button ${styles.actions}`}
                  aria-label={`Abrir agendamento de ${appointment.customer.fullName} na agenda`}
                >
                  <ChevronRight size={20} aria-hidden="true" />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
