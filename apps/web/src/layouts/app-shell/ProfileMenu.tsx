import { Building2, ChevronDown, LogOut, Settings, UserRound } from 'lucide-react';
import { Avatar } from '../../components/Avatar';
import { Spinner } from '../../components/Spinner';
import { ROLE_LABELS } from '../../modules/auth/auth.types';
import { useActiveSession, useAuth } from '../../modules/auth/useAuth';
import { usePopover } from '../../shared/hooks/usePopover';
import { useSubmission } from '../../shared/hooks/useSubmission';
import { useComingSoon, useToast } from '../../shared/toast/useToast';
import styles from './ProfileMenu.module.css';

const MENU_ID = 'profile-menu';

export function ProfileMenu() {
  const { isOpen, toggle, close, containerRef, triggerRef } = usePopover();
  const comingSoon = useComingSoon();
  const showToast = useToast();
  const { signOut } = useAuth();
  const { user, organization } = useActiveSession();
  const { isSubmitting: isSigningOut, run } = useSubmission();
  const roleLabel = ROLE_LABELS[organization.role];

  function handlePlaceholder(feature: string) {
    close();
    comingSoon(feature);
  }

  function handleSignOut() {
    void run(async () => {
      try {
        await signOut();
      } catch {
        showToast({
          title: 'Não foi possível sair',
          description: 'Sua sessão continua ativa. Verifique a conexão e tente novamente.',
        });
      }
    });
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
        aria-label={`Menu do perfil de ${user.name}`}
      >
        <Avatar name={user.name} />
        <span className={styles.identity}>
          <span className={styles.name}>{user.name}</span>
          <span className={styles.role}>{roleLabel}</span>
        </span>
        <ChevronDown size={16} className={styles.chevron} aria-hidden="true" />
      </button>

      {isOpen && (
        <div id={MENU_ID} className="popover">
          <div className={styles.summary}>
            <p className={styles.name}>{user.name}</p>
            <p className={styles.email}>{user.email}</p>
            <p className={styles.organization}>
              <Building2 size={14} aria-hidden="true" />
              <span className={styles.organizationName}>{organization.name}</span>
              <span className={styles.roleTag}>{roleLabel}</span>
            </p>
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
            onClick={handleSignOut}
            disabled={isSigningOut}
            aria-busy={isSigningOut || undefined}
          >
            {isSigningOut ? <Spinner /> : <LogOut size={18} aria-hidden="true" />}
            {isSigningOut ? 'Saindo…' : 'Sair'}
          </button>
        </div>
      )}
    </div>
  );
}
