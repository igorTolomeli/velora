import { useEffect, type ReactNode } from 'react';
import { PageErrorBoundary } from './components/PageErrorBoundary';
import { AppLayout } from './layouts/app-shell/AppLayout';
import { DASHBOARD_PATH, findNavigationItem } from './layouts/app-shell/navigation';
import { AppSplash, SessionErrorScreen } from './layouts/auth/SessionScreens';
import { toSessionStatus } from './modules/auth/auth-context';
import { AuthProvider } from './modules/auth/AuthProvider';
import { AUTH_PATHS, resolveRouteAccess } from './modules/auth/route-access';
import { useAuth } from './modules/auth/useAuth';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { OnboardingPage } from './pages/auth/OnboardingPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { AgendaPage } from './pages/business/AgendaPage';
import { AssistantPage } from './pages/business/AssistantPage';
import { CustomersPage } from './pages/business/CustomersPage';
import { SettingsPage } from './pages/business/SettingsPage';
import { ComingSoonPage } from './pages/ComingSoonPage';
import { DashboardPage } from './pages/DashboardPage';
import { replaceHashPath, useHashLocation } from './shared/navigation/useHashPath';
import { ToastProvider } from './shared/toast/ToastProvider';

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </ToastProvider>
  );
}

function AppRoutes() {
  const { path, params } = useHashLocation();
  const { state, refresh } = useAuth();
  const decision = resolveRouteAccess(toSessionStatus(state), path);
  const redirectTo = decision.kind === 'redirect' ? decision.to : null;

  useEffect(() => {
    if (redirectTo) {
      replaceHashPath(redirectTo);
    }
  }, [redirectTo]);

  if (state.status === 'error') {
    return <SessionErrorScreen onRetry={refresh} />;
  }
  if (decision.kind !== 'render') {
    return <AppSplash />;
  }

  switch (path) {
    case AUTH_PATHS.login:
      return <LoginPage params={params} />;
    case AUTH_PATHS.register:
      return <RegisterPage />;
    case AUTH_PATHS.forgotPassword:
      return <ForgotPasswordPage />;
    case AUTH_PATHS.resetPassword:
      return <ResetPasswordPage key={params.get('token')} params={params} />;
    case AUTH_PATHS.onboarding:
      return <OnboardingPage />;
    default:
      return <AppShell path={path} />;
  }
}

const BUSINESS_PAGES: Record<string, () => ReactNode> = {
  '/agenda': () => <AgendaPage />,
  '/clientes': () => <CustomersPage />,
  '/atendimento': () => <AssistantPage />,
  '/configuracoes': () => <SettingsPage />,
};

function AppShell({ path }: { path: string }) {
  const navigationItem = findNavigationItem(path);
  const activePath = navigationItem?.path ?? DASHBOARD_PATH;
  const renderPage = BUSINESS_PAGES[activePath];

  return (
    <AppLayout activePath={activePath}>
      <PageErrorBoundary key={activePath}>
        {renderPage ? (
          renderPage()
        ) : navigationItem && navigationItem.path !== DASHBOARD_PATH ? (
          <ComingSoonPage item={navigationItem} />
        ) : (
          <DashboardPage />
        )}
      </PageErrorBoundary>
    </AppLayout>
  );
}
