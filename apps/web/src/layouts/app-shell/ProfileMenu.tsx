import { ChevronDown, LogOut, Settings, UserRound } from 'lucide-react';
import { Avatar } from '../../components/Avatar';
import { usePopover } from '../../shared/hooks/usePopover';
import { useComingSoon } from '../../shared/toast/useToast';
import { DEMO_USER } from './shell.demo-data';
import styles from './ProfileMenu.module.css';

const MENU_ID = 'profile-menu';

export function ProfileMenu() {
  const { isOpen, toggle, close, containerRef, triggerRef } = usePopover();
  const comingSoon = useComingSoon();

  function handlePlaceholder(feature: string) {
    close();
    comingSoon(feature);
  }

  return (
    <div ref={containerRef} className="popover-anchor">
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        onClick={toggle}
        aria-expanded={isOpen}
        aria-controls={MENU_ID}
        aria-label={`Menu do perfil de ${DEMO_USER.fullName}`}
      >
        <Avatar name={DEMO_USER.fullName} />
        <span className={styles.identity}>
          <span className={styles.name}>{DEMO_USER.fullName}</span>
          <span className={styles.role}>{DEMO_USER.role}</span>
        </span>
        <ChevronDown size={16} className={styles.chevron} aria-hidden="true" />
      </button>

      {isOpen && (
        <div id={MENU_ID} className="popover">
          <div className={styles.summary}>
            <p className={styles.name}>{DEMO_USER.fullName}</p>
            <p className={styles.role}>{DEMO_USER.role}</p>
          </div>
          <div className="menu-divider" />
          <button type="button" className="menu-item" onClick={() => handlePlaceholder('Perfil')}>
            <UserRound size={18} aria-hidden="true" />
            Meu perfil
          </button>
          <a href="#/configuracoes" className="menu-item" onClick={close}>
            <Settings size={18} aria-hidden="true" />
            Configurações
          </a>
          <div className="menu-divider" />
          <button
            type="button"
            className="menu-item"
            onClick={() => handlePlaceholder('Autenticação')}
          >
            <LogOut size={18} aria-hidden="true" />
            Sair
          </button>
        </div>
      )}
    </div>
  );
}
