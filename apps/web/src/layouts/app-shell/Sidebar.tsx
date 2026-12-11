import { Crown, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { BrandLogo } from '../../components/BrandLogo';
import { ApiStatusIndicator } from '../../modules/health/components/ApiStatusIndicator';
import { useComingSoon } from '../../shared/toast/useToast';
import { DASHBOARD_PATH, NAVIGATION_ITEMS } from './navigation';
import styles from './Sidebar.module.css';

export const SIDEBAR_ID = 'app-sidebar';

interface SidebarProps {
  activePath: string;
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ activePath, isOpen, onClose }: SidebarProps) {
  const sidebarRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const comingSoon = useComingSoon();

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const sidebar = sidebarRef.current;
    const frame = requestAnimationFrame(() => closeButtonRef.current?.focus());

    return () => {
      cancelAnimationFrame(frame);
      if (sidebar?.contains(document.activeElement)) {
        document.querySelector<HTMLElement>(`[aria-controls="${SIDEBAR_ID}"]`)?.focus();
      }
    };
  }, [isOpen]);

  return (
    <aside ref={sidebarRef} id={SIDEBAR_ID} className={styles.sidebar} data-open={isOpen}>
      <div className={styles.brandRow}>
        <a href={`#${DASHBOARD_PATH}`} className={styles.brandLink} onClick={onClose}>
          <BrandLogo wordmarkClassName={styles.brandWordmark} />
        </a>
        <button
          ref={closeButtonRef}
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          aria-label="Fechar menu"
        >
          <X size={20} />
        </button>
      </div>

      <nav className={styles.nav} aria-label="Navegação principal">
        <ul className={styles.navList}>
          {NAVIGATION_ITEMS.map(({ path, label, icon: Icon }) => {
            const isActive = path === activePath;
            return (
              <li key={path}>
                <a
                  href={`#${path}`}
                  className={styles.navLink}
                  aria-current={isActive ? 'page' : undefined}
                  title={label}
                  onClick={onClose}
                >
                  <Icon size={20} strokeWidth={isActive ? 2.25 : 2} aria-hidden="true" />
                  <span className={styles.navLabel}>{label}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className={styles.footer}>
        <div className={styles.promo}>
          <span className={styles.promoIcon} aria-hidden="true">
            <Crown size={18} />
          </span>
          <p className={styles.promoTitle}>VELORA Pro</p>
          <p className={styles.promoText}>
            Relatórios avançados, múltiplos profissionais e automações.
          </p>
          <button
            type="button"
            className={`button button--light ${styles.promoButton}`}
            onClick={() => comingSoon('Planos VELORA Pro')}
          >
            Conhecer planos
          </button>
        </div>
        <ApiStatusIndicator />
      </div>
    </aside>
  );
}
