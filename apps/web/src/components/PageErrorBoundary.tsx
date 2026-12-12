import { CircleAlert, RotateCw } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import styles from './EmptyState.module.css';

interface PageErrorBoundaryProps {
  children: ReactNode;
}

/** Keeps a crashing page from unmounting the app shell. Key it by route to reset on navigation. */
export class PageErrorBoundary extends Component<PageErrorBoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) {
      return this.props.children;
    }
    return (
      <div className={styles.empty} role="alert">
        <span className={`${styles.icon} ${styles.danger}`} aria-hidden="true">
          <CircleAlert size={24} />
        </span>
        <p className={styles.title}>Esta página encontrou um erro</p>
        <p className={styles.description}>
          Recarregue a página. Se o problema continuar, tente novamente mais tarde.
        </p>
        <button
          type="button"
          className="button button--secondary"
          onClick={() => window.location.reload()}
        >
          <RotateCw size={16} aria-hidden="true" />
          Recarregar
        </button>
      </div>
    );
  }
}
