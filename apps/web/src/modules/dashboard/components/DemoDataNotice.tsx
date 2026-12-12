import { Info } from 'lucide-react';
import styles from './DemoDataNotice.module.css';

export function DemoDataNotice({ organizationName }: { organizationName: string }) {
  return (
    <aside className={styles.notice} aria-label="Aviso sobre dados de demonstração">
      <span className={styles.icon} aria-hidden="true">
        <Info size={18} />
      </span>
      <p className={styles.text}>
        <strong className={styles.title}>Gráfico de faturamento ilustrativo.</strong> Os valores do
        gráfico são exemplos e não representam {organizationName}: o módulo financeiro ainda não
        existe. Indicadores, agendamentos e atividades vêm dos dados reais do seu negócio.
      </p>
    </aside>
  );
}
