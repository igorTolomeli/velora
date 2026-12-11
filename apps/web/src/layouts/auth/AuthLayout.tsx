import { CalendarCheck, MessagesSquare, Sparkles, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrandLogo } from '../../components/BrandLogo';
import styles from './AuthLayout.module.css';

interface Highlight {
  icon: LucideIcon;
  title: string;
  description: string;
}

const HIGHLIGHTS: readonly Highlight[] = [
  {
    icon: CalendarCheck,
    title: 'Agenda e clientes em um só lugar',
    description: 'Organize horários, histórico e relacionamento sem planilhas.',
  },
  {
    icon: MessagesSquare,
    title: 'Atendimento conectado',
    description: 'Conversas com clientes integradas ao dia a dia do negócio.',
  },
  {
    icon: Sparkles,
    title: 'Inteligência a seu favor',
    description: 'Sugestões para crescer com base nos dados do seu negócio.',
  },
];

interface AuthLayoutProps {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className={styles.layout}>
      <aside className={styles.brandPanel}>
        <a href="#/entrar" className={styles.brandLink}>
          <BrandLogo />
        </a>
        <div className={styles.pitch}>
          <h2 className={styles.pitchTitle}>
            Gestão inteligente para negócios que cuidam de pessoas.
          </h2>
          <ul className={styles.highlights}>
            {HIGHLIGHTS.map(({ icon: Icon, title: highlightTitle, description }) => (
              <li key={highlightTitle} className={styles.highlight}>
                <span className={styles.highlightIcon} aria-hidden="true">
                  <Icon size={18} />
                </span>
                <span>
                  <span className={styles.highlightTitle}>{highlightTitle}</span>
                  <span className={styles.highlightText}>{description}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className={styles.legal}>© {new Date().getFullYear()} VELORA</p>
      </aside>

      <main className={styles.main}>
        <div className={styles.card}>
          <span className={styles.mobileBrand}>
            <BrandLogo variant="dark" />
          </span>
          <header className={styles.header}>
            <h1 className={styles.title}>{title}</h1>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </header>
          {children}
        </div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </main>
    </div>
  );
}
