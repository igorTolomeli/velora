import { Menu, Search } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BrandLogo } from '../../components/BrandLogo';
import { useToast } from '../../shared/toast/useToast';
import { NotificationsMenu } from './NotificationsMenu';
import { ProfileMenu } from './ProfileMenu';
import { SIDEBAR_ID } from './Sidebar';
import styles from './Topbar.module.css';

interface TopbarProps {
  isNavigationOpen: boolean;
  onOpenNavigation: () => void;
}

export function Topbar({ isNavigationOpen, onOpenNavigation }: TopbarProps) {
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const showToast = useToast();

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, []);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    if (!term) {
      return;
    }
    showToast({
      title: 'Busca global em breve',
      description: `A pesquisa por “${term}” estará disponível com os módulos de clientes e agenda.`,
    });
  }

  return (
    <header className={styles.topbar}>
      <button
        type="button"
        className={`icon-button ${styles.menuButton}`}
        onClick={onOpenNavigation}
        aria-label="Abrir menu de navegação"
        aria-expanded={isNavigationOpen}
        aria-controls={SIDEBAR_ID}
      >
        <Menu size={22} aria-hidden="true" />
      </button>

      <a href="#/" className={styles.mobileBrand}>
        <BrandLogo variant="dark" wordmarkClassName={styles.mobileWordmark} />
      </a>

      <form role="search" className={styles.search} onSubmit={handleSearch}>
        <Search size={18} className={styles.searchIcon} aria-hidden="true" />
        <input
          ref={searchInputRef}
          type="search"
          className={styles.searchInput}
          placeholder="Buscar clientes, agendamentos, serviços…"
          aria-label="Busca global"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <kbd className={styles.shortcut} aria-hidden="true">
          Ctrl K
        </kbd>
      </form>

      <div className={styles.actions}>
        <NotificationsMenu />
        <span className={styles.divider} aria-hidden="true" />
        <ProfileMenu />
      </div>
    </header>
  );
}
