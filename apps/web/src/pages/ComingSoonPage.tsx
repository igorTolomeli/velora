import { ArrowLeft } from 'lucide-react';
import { Card } from '../components/Card';
import { PageHeader } from '../components/PageHeader';
import { DASHBOARD_PATH, type NavigationItem } from '../layouts/app-shell/navigation';
import styles from './ComingSoonPage.module.css';

interface ComingSoonPageProps {
  item: NavigationItem;
}

export function ComingSoonPage({ item }: ComingSoonPageProps) {
  const { label, description, icon: Icon } = item;

  return (
    <div className={styles.page}>
      <PageHeader title={label} subtitle={description} />
      <Card className={styles.card}>
        <span className={styles.icon} aria-hidden="true">
          <Icon size={28} />
        </span>
        <h2 className={styles.title}>Módulo em desenvolvimento</h2>
        <p className={styles.text}>
          O módulo {label} ainda não está disponível. Ele aparecerá aqui assim que for lançado.
        </p>
        <a href={`#${DASHBOARD_PATH}`} className="button button--primary">
          <ArrowLeft size={18} aria-hidden="true" />
          Voltar ao dashboard
        </a>
      </Card>
    </div>
  );
}
