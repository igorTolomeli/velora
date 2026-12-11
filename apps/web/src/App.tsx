import { AppLayout } from './layouts/app-shell/AppLayout';
import { DASHBOARD_PATH, findNavigationItem } from './layouts/app-shell/navigation';
import { ComingSoonPage } from './pages/ComingSoonPage';
import { DashboardPage } from './pages/DashboardPage';
import { useHashPath } from './shared/navigation/useHashPath';
import { ToastProvider } from './shared/toast/ToastProvider';

export function App() {
  const path = useHashPath();
  const navigationItem = findNavigationItem(path);
  const activePath = navigationItem?.path ?? DASHBOARD_PATH;

  return (
    <ToastProvider>
      <AppLayout activePath={activePath}>
        {navigationItem && navigationItem.path !== DASHBOARD_PATH ? (
          <ComingSoonPage key={navigationItem.path} item={navigationItem} />
        ) : (
          <DashboardPage />
        )}
      </AppLayout>
    </ToastProvider>
  );
}
