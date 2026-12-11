import { RefreshCw } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { Spinner } from '../../components/Spinner';
import { useSubmission } from '../../shared/hooks/useSubmission';
import styles from './SessionScreens.module.css';

export function AppSplash() {
  return (
    <div className={styles.screen} role="status">
      <BrandLogo variant="dark" />
      <span className={styles.loading}>
        <Spinner />
        Carregando…
      </span>
    </div>
  );
}

export function SessionErrorScreen({ onRetry }: { onRetry: () => Promise<void> }) {
  const { isSubmitting, run } = useSubmission();

  return (
    <div className={styles.screen}>
      <BrandLogo variant="dark" />
      <div className={styles.panel} role="alert">
        <h1 className={styles.title}>Não foi possível carregar sua sessão</h1>
        <p className={styles.text}>
          O servidor da VELORA não respondeu. Verifique sua conexão e tente novamente.
        </p>
        <button
          type="button"
          className="button button--primary"
          disabled={isSubmitting}
          onClick={() => void run(() => onRetry().catch(() => undefined))}
        >
          {isSubmitting ? <Spinner /> : <RefreshCw size={18} aria-hidden="true" />}
          Tentar novamente
        </button>
      </div>
    </div>
  );
}
