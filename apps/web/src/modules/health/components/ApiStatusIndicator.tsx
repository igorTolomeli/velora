import { useApiHealth, type ApiHealthState } from '../useApiHealth';
import styles from './ApiStatusIndicator.module.css';

type IndicatorTone = 'checking' | 'online' | 'degraded' | 'offline';

function describe(state: ApiHealthState): { tone: IndicatorTone; label: string } {
  switch (state.status) {
    case 'loading':
      return { tone: 'checking', label: 'Verificando sistema…' };
    case 'error':
      return { tone: 'offline', label: 'API indisponível' };
    case 'success':
      return state.report.checks.database.status === 'up'
        ? { tone: 'online', label: 'Sistema online' }
        : { tone: 'degraded', label: 'Banco de dados indisponível' };
  }
}

export function ApiStatusIndicator() {
  const { state, refresh } = useApiHealth();
  const { tone, label } = describe(state);

  return (
    <button
      type="button"
      className={styles.indicator}
      onClick={refresh}
      disabled={state.status === 'loading'}
      title="Verificar status novamente"
    >
      <span className={`${styles.dot} ${styles[tone]}`} aria-hidden="true" />
      <span className={styles.label}>{label}</span>
    </button>
  );
}
