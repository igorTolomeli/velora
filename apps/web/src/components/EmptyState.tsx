import { CircleAlert, RotateCw, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Spinner } from './Spinner';
import styles from './EmptyState.module.css';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}

export function EmptyState({ icon: Icon, title, description, action, compact }: EmptyStateProps) {
  return (
    <div className={compact ? `${styles.empty} ${styles.compact}` : styles.empty}>
      <span className={styles.icon} aria-hidden="true">
        <Icon size={compact ? 20 : 26} />
      </span>
      <p className={styles.title}>{title}</p>
      {description && <p className={styles.description}>{description}</p>}
      {action}
    </div>
  );
}

export function LoadingState({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div className={styles.loading} role="status">
      <Spinner />
      {label}
    </div>
  );
}

export function LoadErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={styles.empty} role="alert">
      <span className={`${styles.icon} ${styles.danger}`} aria-hidden="true">
        <CircleAlert size={24} />
      </span>
      <p className={styles.title}>Não foi possível carregar</p>
      <p className={styles.description}>{message}</p>
      <button type="button" className="button button--secondary" onClick={onRetry}>
        <RotateCw size={16} aria-hidden="true" />
        Tentar novamente
      </button>
    </div>
  );
}
