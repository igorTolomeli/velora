import { ArrowRight, CalendarDays, Clock, Ellipsis } from 'lucide-react';
import { Avatar } from '../../../components/Avatar';
import { Card } from '../../../components/Card';
import { StatusBadge } from '../../../components/StatusBadge';
import { useComingSoon } from '../../../shared/toast/useToast';
import { APPOINTMENT_STATUS, type Appointment } from '../dashboard.types';
import styles from './UpcomingAppointments.module.css';

interface UpcomingAppointmentsProps {
  appointments: readonly Appointment[];
}

export function UpcomingAppointments({ appointments }: UpcomingAppointmentsProps) {
  const comingSoon = useComingSoon();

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
      <ul className={styles.list}>
        {appointments.map((appointment) => {
          const status = APPOINTMENT_STATUS[appointment.status];
          return (
            <li key={appointment.id} className={styles.item}>
              <div className={styles.person}>
                <Avatar name={appointment.customerName} tone={appointment.tone} />
                <div className={styles.personText}>
                  <p className={styles.name}>{appointment.customerName}</p>
                  <p className={styles.service}>{appointment.serviceName}</p>
                </div>
              </div>
              <p className={styles.when}>
                <span className={styles.whenPart}>
                  <CalendarDays size={16} aria-hidden="true" />
                  {appointment.dayLabel}
                </span>
                <span className={styles.whenPart}>
                  <Clock size={16} aria-hidden="true" />
                  {appointment.time}
                </span>
              </p>
              <div className={styles.status}>
                <StatusBadge tone={status.tone} label={status.label} withDot />
              </div>
              <button
                type="button"
                className={`icon-button ${styles.actions}`}
                aria-label={`Ações do agendamento de ${appointment.customerName}`}
                onClick={() => comingSoon('Ações de agendamento')}
              >
                <Ellipsis size={20} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
