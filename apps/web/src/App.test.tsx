import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { ORGANIZATION, json, meResponse, mockApi, unauthenticated } from './test/api-mock';

function renderAt(hash: string) {
  window.location.hash = hash;
  return { user: userEvent.setup(), ...render(<App />) };
}

function deferred() {
  let resolve: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const SIGNED_IN = () => json(200, meResponse());
const NEEDS_ONBOARDING = () => json(200, meResponse(null));

describe('protected routes', () => {
  it('sends visitors without a session to the login page', async () => {
    mockApi({ 'GET /api/me': unauthenticated });
    renderAt('#/clientes');

    expect(await screen.findByRole('heading', { name: 'Bem-vindo(a) de volta' })).toBeVisible();
    expect(window.location.hash).toBe('#/entrar');
  });

  it('sends users without an organization to onboarding', async () => {
    mockApi({ 'GET /api/me': NEEDS_ONBOARDING });
    renderAt('#/');

    expect(await screen.findByRole('heading', { name: 'Configure seu negócio' })).toBeVisible();
    expect(window.location.hash).toBe('#/configurar-negocio');
  });

  it('keeps onboarded users away from the guest pages', async () => {
    mockApi({ 'GET /api/me': SIGNED_IN });
    renderAt('#/entrar');

    expect(await screen.findByRole('heading', { name: 'Olá, Maria!' })).toBeVisible();
    expect(window.location.hash).toBe('#/');
  });

  it('shows a loading screen while the session loads', async () => {
    const me = deferred();
    mockApi({ 'GET /api/me': () => me.promise });
    renderAt('#/');

    expect(screen.getByText('Carregando…')).toBeVisible();
    me.resolve(unauthenticated());
    expect(await screen.findByRole('heading', { name: 'Bem-vindo(a) de volta' })).toBeVisible();
  });

  it('offers a retry when the session cannot be loaded', async () => {
    mockApi({ 'GET /api/me': [() => json(500, {}), SIGNED_IN] });
    const { user } = renderAt('#/');

    await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('heading', { name: 'Olá, Maria!' })).toBeVisible();
  });
});

describe('dashboard', () => {
  it('shows the signed-in user, real metrics and flags only the revenue chart as illustrative', async () => {
    mockApi({
      'GET /api/me': SIGNED_IN,
      'GET /api/dashboard/summary': () =>
        json(200, {
          summary: {
            timezone: 'America/Sao_Paulo',
            metrics: {
              totalCustomers: 3,
              appointmentsToday: 2,
              upcomingWeek: 5,
              appointmentsThisMonth: 7,
              assistantBookingsThisMonth: 1,
              pendingHandoffs: 1,
            },
            upcoming: [],
            recentActivity: [],
          },
        }),
    });
    const { user } = renderAt('#/');

    expect(await screen.findByRole('heading', { name: 'Olá, Maria!' })).toBeVisible();
    expect(screen.getByText(ORGANIZATION.name)).toBeVisible();
    const metrics = await screen.findByRole('region', { name: 'Indicadores principais' });
    expect(within(metrics).getByText('Clientes cadastrados').nextSibling).toHaveTextContent('3');
    expect(within(metrics).getByText('5 agendamentos nos próximos 7 dias')).toBeVisible();
    expect(within(metrics).getByText('1 conversa aguarda a equipe')).toBeVisible();
    expect(screen.getByText('Nenhum agendamento futuro')).toBeVisible();
    expect(screen.getByText('Nenhuma atividade ainda')).toBeVisible();
    expect(screen.getByLabelText('Aviso sobre dados de demonstração')).toHaveTextContent(
      'não representam Clínica Bem-Estar',
    );
    expect(screen.queryByText(/Ana Ribeiro|Mariana Costa|Avaliação média/)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Menu do perfil de Maria Souza' }));
    const menu = document.getElementById('profile-menu');
    expect(menu).not.toBeNull();
    expect(within(menu as HTMLElement).getByText('maria.souza@example.com')).toBeVisible();
    expect(within(menu as HTMLElement).getAllByText('Proprietário(a)')).not.toHaveLength(0);
  });
});

describe('logout', () => {
  it('ends the session on the server and returns to the login page', async () => {
    const api = mockApi({
      'GET /api/me': [SIGNED_IN, unauthenticated],
      'POST /api/auth/sign-out': () => json(200, { success: true }),
    });
    const { user } = renderAt('#/');

    await user.click(await screen.findByRole('button', { name: 'Menu do perfil de Maria Souza' }));
    await user.click(screen.getByRole('button', { name: 'Sair' }));

    expect(await screen.findByRole('heading', { name: 'Bem-vindo(a) de volta' })).toBeVisible();
    expect(api.callsTo('POST', '/api/auth/sign-out')).toHaveLength(1);
    expect(window.location.hash).toBe('#/entrar');
  });

  it('stays signed in and says so when the server keeps the session', async () => {
    mockApi({
      'GET /api/me': SIGNED_IN,
      'POST /api/auth/sign-out': () => json(500, {}),
    });
    const { user } = renderAt('#/');

    await user.click(await screen.findByRole('button', { name: 'Menu do perfil de Maria Souza' }));
    await user.click(screen.getByRole('button', { name: 'Sair' }));

    expect(await screen.findByText('Não foi possível sair')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Olá, Maria!' })).toBeVisible();
  });
});

describe('login', () => {
  it('validates the fields before calling the API', async () => {
    const api = mockApi({ 'GET /api/me': unauthenticated });
    const { user } = renderAt('#/entrar');

    await user.click(await screen.findByRole('button', { name: 'Entrar' }));

    expect(screen.getByText('Informe seu e-mail.')).toBeVisible();
    expect(screen.getByText('Informe sua senha.')).toBeVisible();
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true');
    expect(api.callsTo('POST', '/api/auth/sign-in/email')).toHaveLength(0);
  });

  it('shows a generic error for wrong credentials', async () => {
    mockApi({
      'GET /api/me': unauthenticated,
      'POST /api/auth/sign-in/email': () =>
        json(401, { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' }),
    });
    const { user } = renderAt('#/entrar');

    await user.type(await screen.findByLabelText('E-mail'), 'maria.souza@example.com');
    await user.type(screen.getByLabelText('Senha'), 'senha-errada');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.');
  });

  it('explains rate limiting', async () => {
    mockApi({
      'GET /api/me': unauthenticated,
      'POST /api/auth/sign-in/email': () => json(429, { message: 'Too many requests.' }),
    });
    const { user } = renderAt('#/entrar');

    await user.type(await screen.findByLabelText('E-mail'), 'maria.souza@example.com');
    await user.type(screen.getByLabelText('Senha'), 'senha-segura-123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas');
  });

  it('submits once, shows the loading state and opens the dashboard', async () => {
    const signIn = deferred();
    const api = mockApi({
      'GET /api/me': [unauthenticated, SIGNED_IN],
      'POST /api/auth/sign-in/email': () => signIn.promise,
    });
    const { user } = renderAt('#/entrar');

    await user.type(await screen.findByLabelText('E-mail'), ' Maria.Souza@Example.com ');
    await user.type(screen.getByLabelText('Senha'), 'senha-segura-123');
    await user.click(screen.getByLabelText('Manter conectado neste dispositivo'));
    await user.keyboard('{Enter}');
    await user.keyboard('{Enter}');

    const button = screen.getByRole('button', { name: /Entrando/ });
    expect(button).toBeDisabled();
    expect(api.callsTo('POST', '/api/auth/sign-in/email')).toEqual([
      {
        method: 'POST',
        path: '/api/auth/sign-in/email',
        body: { email: 'maria.souza@example.com', password: 'senha-segura-123', rememberMe: false },
      },
    ]);

    signIn.resolve(json(200, { redirect: false }));
    expect(await screen.findByRole('heading', { name: 'Olá, Maria!' })).toBeVisible();
  });

  it('toggles password visibility', async () => {
    mockApi({ 'GET /api/me': unauthenticated });
    const { user } = renderAt('#/entrar');

    const password = await screen.findByLabelText('Senha');
    expect(password).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(password).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Ocultar senha' }));
    expect(password).toHaveAttribute('type', 'password');
  });
});

describe('registration', () => {
  async function fillForm(user: ReturnType<typeof userEvent.setup>, confirmation: string) {
    await user.type(await screen.findByLabelText('Nome completo'), '  Maria   Souza ');
    await user.type(screen.getByLabelText('E-mail'), 'Maria.Souza@Example.com');
    await user.type(screen.getByLabelText('Senha'), 'senha-segura-123');
    await user.type(screen.getByLabelText('Confirmar senha'), confirmation);
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));
  }

  it('validates every field', async () => {
    const api = mockApi({ 'GET /api/me': unauthenticated });
    const { user } = renderAt('#/criar-conta');

    await user.type(await screen.findByLabelText('Senha'), 'curta');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(screen.getByText('Informe seu nome completo.')).toBeVisible();
    expect(screen.getByText('Informe seu e-mail.')).toBeVisible();
    expect(screen.getByText('A senha precisa ter pelo menos 8 caracteres.')).toBeVisible();
    expect(screen.getByText('Confirme sua senha.')).toBeVisible();
    expect(api.callsTo('POST', '/api/auth/sign-up/email')).toHaveLength(0);
  });

  it('rejects a confirmation that does not match', async () => {
    const api = mockApi({ 'GET /api/me': unauthenticated });
    const { user } = renderAt('#/criar-conta');

    await fillForm(user, 'outra-senha-123');

    expect(screen.getByText('As senhas não coincidem.')).toBeVisible();
    expect(api.callsTo('POST', '/api/auth/sign-up/email')).toHaveLength(0);
  });

  it('reports an email that is already registered', async () => {
    mockApi({
      'GET /api/me': unauthenticated,
      'POST /api/auth/sign-up/email': () =>
        json(422, { code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL', message: 'User exists' }),
    });
    const { user } = renderAt('#/criar-conta');

    await fillForm(user, 'senha-segura-123');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Já existe uma conta com este e-mail',
    );
  });

  it('creates the account with normalized data and continues to onboarding', async () => {
    const api = mockApi({
      'GET /api/me': [unauthenticated, NEEDS_ONBOARDING],
      'POST /api/auth/sign-up/email': () => json(200, { token: null }),
    });
    const { user } = renderAt('#/criar-conta');

    await fillForm(user, 'senha-segura-123');

    expect(await screen.findByRole('heading', { name: 'Configure seu negócio' })).toBeVisible();
    expect(api.callsTo('POST', '/api/auth/sign-up/email')[0]?.body).toEqual({
      name: 'Maria Souza',
      email: 'maria.souza@example.com',
      password: 'senha-segura-123',
    });
  });
});

describe('onboarding', () => {
  it('requires a business name', async () => {
    const api = mockApi({ 'GET /api/me': NEEDS_ONBOARDING });
    const { user } = renderAt('#/configurar-negocio');

    await user.click(await screen.findByRole('button', { name: 'Continuar para o painel' }));

    expect(screen.getByText('Informe o nome do seu negócio.')).toBeVisible();
    expect(api.callsTo('POST', '/api/organizations')).toHaveLength(0);
  });

  it('creates the organization and opens the dashboard', async () => {
    const api = mockApi({
      'GET /api/me': [NEEDS_ONBOARDING, SIGNED_IN],
      'POST /api/organizations': () => json(201, { organization: ORGANIZATION }),
    });
    const { user } = renderAt('#/configurar-negocio');

    await user.type(await screen.findByLabelText('Nome do negócio'), ' Clínica   Bem-Estar ');
    await user.click(screen.getByLabelText('Saúde e bem-estar'));
    await user.click(screen.getByRole('button', { name: 'Continuar para o painel' }));

    expect(await screen.findByRole('heading', { name: 'Olá, Maria!' })).toBeVisible();
    expect(window.location.hash).toBe('#/');
    expect(api.callsTo('POST', '/api/organizations')[0]?.body).toEqual({
      name: 'Clínica Bem-Estar',
      type: 'health_wellness',
    });
  });

  it('follows the server when the user is already onboarded', async () => {
    mockApi({
      'GET /api/me': [NEEDS_ONBOARDING, SIGNED_IN],
      'POST /api/organizations': () =>
        json(409, { error: { code: 'ALREADY_ONBOARDED', message: 'Already onboarded.' } }),
    });
    const { user } = renderAt('#/configurar-negocio');

    await user.type(await screen.findByLabelText('Nome do negócio'), 'Studio Forma');
    await user.click(screen.getByRole('button', { name: 'Continuar para o painel' }));

    expect(await screen.findByRole('heading', { name: 'Olá, Maria!' })).toBeVisible();
  });
});

describe('password recovery', () => {
  it('requests a reset link and never claims the email was sent', async () => {
    const api = mockApi({
      'GET /api/me': unauthenticated,
      'POST /api/auth/request-password-reset': () => json(200, { status: true }),
    });
    const { user } = renderAt('#/esqueci-a-senha');

    await user.type(await screen.findByLabelText('E-mail'), 'Maria.Souza@Example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar link de redefinição' }));

    expect(await screen.findByRole('heading', { name: 'Verifique seu e-mail' })).toBeVisible();
    expect(screen.getByText(/Se existir uma conta VELORA para/)).toBeVisible();
    expect(api.callsTo('POST', '/api/auth/request-password-reset')[0]?.body).toEqual({
      email: 'maria.souza@example.com',
      redirectTo: `${window.location.origin}/#/redefinir-senha`,
    });
  });

  it('explains an incomplete reset link', async () => {
    mockApi({ 'GET /api/me': unauthenticated });
    renderAt('#/redefinir-senha');

    expect(await screen.findByRole('heading', { name: 'Link inválido' })).toBeVisible();
  });

  it('reports an expired token', async () => {
    mockApi({
      'GET /api/me': unauthenticated,
      'POST /api/auth/reset-password': () =>
        json(400, { code: 'INVALID_TOKEN', message: 'Invalid token' }),
    });
    const { user } = renderAt('#/redefinir-senha?token=expired');

    await user.type(await screen.findByLabelText('Nova senha'), 'nova-senha-456');
    await user.type(screen.getByLabelText('Confirmar nova senha'), 'nova-senha-456');
    await user.click(screen.getByRole('button', { name: 'Redefinir senha' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('inválido ou expirou');
  });

  it('resets the password with the token from the link', async () => {
    const api = mockApi({
      'GET /api/me': unauthenticated,
      'POST /api/auth/reset-password': () => json(200, { status: true }),
    });
    const { user } = renderAt('#/redefinir-senha?token=abc123');

    await user.type(await screen.findByLabelText('Nova senha'), 'nova-senha-456');
    await user.type(screen.getByLabelText('Confirmar nova senha'), 'nova-senha-456');
    await user.click(screen.getByRole('button', { name: 'Redefinir senha' }));

    expect(await screen.findByRole('heading', { name: 'Senha redefinida' })).toBeVisible();
    expect(api.callsTo('POST', '/api/auth/reset-password')[0]?.body).toEqual({
      token: 'abc123',
      newPassword: 'nova-senha-456',
    });

    await user.click(screen.getByRole('link', { name: 'Entrar com a nova senha' }));
    await waitFor(() =>
      expect(screen.getByText('Senha redefinida. Entre com a nova senha.')).toBeVisible(),
    );
  });
});
