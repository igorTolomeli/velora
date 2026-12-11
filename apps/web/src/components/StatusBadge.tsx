import styles from './StatusBadge.module.css';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'primary' | 'neutral';

interface StatusBadgeProps {
  tone: StatusTone;
  label: string;
  withDot?: boolean;
}

export function StatusBadge({ tone, label, withDot = false }: StatusBadgeProps) {
  return (
    <span className={`${styles.badge} ${styles[tone]}`}>
      {withDot && <span className={styles.dot} aria-hidden="true" />}
      {label}
    </span>
  );
}
