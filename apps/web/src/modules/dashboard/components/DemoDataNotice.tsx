import { Info } from 'lucide-react';
import styles from './DemoDataNotice.module.css';

export function DemoDataNotice({ organizationName }: { organizationName: string }) {
  return (
    <aside className={styles.notice} aria-label="Aviso sobre dados de demonstração">
      <span className={styles.icon} aria-hidden="true">
        <Info size={18} />
      </span>
      <p className={styles.text}>
        <strong className={styles.title}>Dados de demonstração.</strong> Indicadores, agendamentos,
        atividades e sugestões abaixo são exemplos ilustrativos e não representam {organizationName}
        . Eles serão substituídos pelos dados reais quando os módulos de agenda, clientes e
        financeiro estiverem disponíveis.
      </p>
    </aside>
  );
}
