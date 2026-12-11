import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import styles from './AppLayout.module.css';

interface AppLayoutProps {
  activePath: string;
  children: ReactNode;
}

export function AppLayout({ activePath, children }: AppLayoutProps) {
  const [isNavigationOpen, setIsNavigationOpen] = useState(false);
  const closeNavigation = useCallback(() => setIsNavigationOpen(false), []);

  useEffect(() => {
    if (!isNavigationOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsNavigationOpen(false);
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isNavigationOpen]);

  return (
    <div className={styles.shell}>
      <Sidebar activePath={activePath} isOpen={isNavigationOpen} onClose={closeNavigation} />
      <div
        className={styles.overlay}
        data-open={isNavigationOpen}
        onClick={closeNavigation}
        aria-hidden="true"
      />
      <div className={styles.main}>
        <Topbar
          isNavigationOpen={isNavigationOpen}
          onOpenNavigation={() => setIsNavigationOpen(true)}
        />
        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}
