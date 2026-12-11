import { Card } from '../../../components/Card';
import { formatTimeAgo } from '../../../shared/format';
import { useComingSoon } from '../../../shared/toast/useToast';
import { toneClassName } from '../../../shared/tones';
import type { Activity } from '../dashboard.types';
import styles from './RecentActivity.module.css';

interface RecentActivityProps {
  activities: readonly Activity[];
}

export function RecentActivity({ activities }: RecentActivityProps) {
  const comingSoon = useComingSoon();

  return (
    <Card
      title="Atividade recente"
      actions={
        <button
          type="button"
          className={styles.viewAll}
          onClick={() => comingSoon('Histórico de atividades')}
        >
          Ver tudo
        </button>
      }
    >
      <ol className={styles.timeline}>
        {activities.map(({ id, title, description, minutesAgo, tone, icon: Icon }) => (
          <li key={id} className={`${styles.item} ${toneClassName(tone)}`}>
            <span className={`tone-tile ${styles.icon}`} aria-hidden="true">
              <Icon size={18} />
            </span>
            <div className={styles.body}>
              <div className={styles.titleRow}>
                <p className={styles.title}>{title}</p>
                <span className={styles.time}>{formatTimeAgo(minutesAgo)}</span>
              </div>
              <p className={styles.description}>{description}</p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
