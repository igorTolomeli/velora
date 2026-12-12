import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../../App';
import type {
  Appointment,
  Conversation,
  Customer,
  Location,
  Service,
  Slot,
} from '../../modules/business/business.types';
import { ORGANIZATION, json, meResponse, mockApi } from '../../test/api-mock';

function renderAt(hash: string) {
  window.location.hash = hash;
  return { user: userEvent.setup(), ...render(<App />) };
}

const SIGNED_IN = () => json(200, meResponse());
const SIGNED_IN_AS_MEMBER = () => json(200, meResponse({ ...ORGANIZATION, role: 'member' }));

const CUSTOMER: Customer = {
  id: '0193b7e2-0000-7000-8000-0000000000c1',
  fullName: 'Ana Souza',
  phone: '+5511987654321',
  email: 'ana@example.com',
  notes: null,
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
};

const LOCATION: Location = {
  id: '0193b7e2-0000-7000-8000-0000000000l1',
  name: 'Studio Centro',
  address: 'Rua A, 10',
  type: 'clinic',
  active: true,
};

const SERVICE: Service = {
  id: '0193b7e2-0000-7000-8000-0000000000s1',
  name: 'Limpeza de pele',
  description: null,
  durationMinutes: 60,
  priceCents: 15000,
  active: true,
  locations: [LOCATION],
};

const SLOTS: Slot[] = [
  {
    startsAt: '2026-12-14T12:00:00.000Z',
    endsAt: '2026-12-14T13:00:00.000Z',
    localStart: '2026-12-14T09:00:00-03:00',
    localDate: '2026-12-14',
    localTime: '09:00',
  },
  {
    startsAt: '2026-12-14T12:30:00.000Z',
    endsAt: '2026-12-14T13:30:00.000Z',
    localStart: '2026-12-14T09:30:00-03:00',
    localDate: '2026-12-14',
    localTime: '09:30',
  },
];

const APPOINTMENT: Appointment = {
  id: '0193b7e2-0000-7000-8000-0000000000a1',
  startsAt: SLOTS[0]?.startsAt ?? '',
  endsAt: SLOTS[0]?.endsAt ?? '',
  status: 'confirmed',
  source: 'staff',
  notes: null,
  conversationId: null,
  createdAt: '2026-12-11T12:00:00.000Z',
  customer: { id: CUSTOMER.id, fullName: CUSTOMER.fullName, phone: CUSTOMER.phone },
  service: { id: SERVICE.id, name: SERVICE.name, durationMinutes: 60, priceCents: 15000 },
  location: { id: LOCATION.id, name: LOCATION.name, type: 'clinic' },
};

const CONVERSATION: Conversation = {
  id: '0193b7e2-0000-7000-8000-0000000000v1',
  title: 'Simulação 1',
  channel: 'simulator',
  status: 'open',
  handoffReason: null,
  customer: null,
  lastMessageAt: '2026-12-11T12:00:00.000Z',
  preview: null,
};

const validationError = (field: string, message: string) =>
  json(400, {
    error: { code: 'VALIDATION_ERROR', message: 'Invalid', details: [{ field, message }] },
  });

describe('customers page', () => {
  it('creates a customer and opens the record', async () => {
    const api = mockApi({
      'GET /api/me': SIGNED_IN,
      'GET /api/customers': [
        () => json(200, { customers: [] }),
        () => json(200, { customers: [CUSTOMER] }),
      ],
      'POST /api/customers': () => json(201, { customer: CUSTOMER }),
      [`GET /api/customers/${CUSTOMER.id}`]: () =>
        json(200, { customer: { ...CUSTOMER, appointments: [APPOINTMENT] } }),
    });
    const { user } = renderAt('#/clientes');

    expect(await screen.findByText('Nenhum cliente cadastrado')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Novo cliente' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo cliente' });
    await user.type(within(dialog).getByLabelText('Nome completo'), 'Ana Souza');
    await user.type(within(dialog).getByLabelText('Telefone'), '(11) 98765-4321');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    const record = await screen.findByRole('dialog', { name: 'Ana Souza' });
    expect(api.callsTo('POST', '/api/customers')[0]?.body).toEqual({
      fullName: 'Ana Souza',
      phone: '(11) 98765-4321',
      email: '',
      notes: '',
    });
    expect(await within(record).findByText('Limpeza de pele')).toBeVisible();
    expect(within(record).getByText('Confirmado')).toBeVisible();
  });

  it('validates locally and shows server field errors', async () => {
    const api = mockApi({
      'GET /api/me': SIGNED_IN,
      'GET /api/customers': () => json(200, { customers: [] }),
      'POST /api/customers': () =>
        json(409, { error: { code: 'CUSTOMER_PHONE_TAKEN', message: 'taken' } }),
    });
    const { user } = renderAt('#/clientes');

    await user.click(await screen.findByRole('button', { name: 'Novo cliente' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo cliente' });
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(within(dialog).getByText('Informe o nome completo.')).toBeVisible();
    expect(api.callsTo('POST', '/api/customers')).toHaveLength(0);

    await user.type(within(dialog).getByLabelText('Nome completo'), 'Ana Souza');
    await user.type(within(dialog).getByLabelText('Telefone'), '11987654321');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(
      await within(dialog).findByText('Já existe um cliente com este telefone.'),
    ).toBeVisible();
  });
});

describe('settings page', () => {
  it('creates a service with the price in cents and the chosen location', async () => {
    const api = mockApi({
      'GET /api/me': SIGNED_IN,
      'GET /api/services': () => json(200, { services: [] }),
      'GET /api/locations': () => json(200, { locations: [LOCATION] }),
      'POST /api/services': () => json(201, { service: SERVICE }),
    });
    const { user } = renderAt('#/configuracoes');

    await user.click(await screen.findByRole('button', { name: 'Novo serviço' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo serviço' });
    await user.type(within(dialog).getByLabelText('Nome'), 'Limpeza de pele');
    await user.clear(within(dialog).getByLabelText('Duração (minutos)'));
    await user.type(within(dialog).getByLabelText('Duração (minutos)'), '50');
    await user.type(within(dialog).getByLabelText('Preço (R$)'), '150,00');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Studio Centro' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(api.callsTo('POST', '/api/services')).toHaveLength(1));
    expect(api.callsTo('POST', '/api/services')[0]?.body).toEqual({
      name: 'Limpeza de pele',
      description: '',
      durationMinutes: 50,
      priceCents: 15000,
      active: true,
      locationIds: [LOCATION.id],
    });
  });

  it('is read-only for members', async () => {
    mockApi({
      'GET /api/me': SIGNED_IN_AS_MEMBER,
      'GET /api/services': () => json(200, { services: [SERVICE] }),
      'GET /api/locations': () => json(200, { locations: [LOCATION] }),
      'GET /api/business-hours': () =>
        json(200, {
          timezone: 'America/Sao_Paulo',
          intervals: [{ weekday: 1, start: '09:00', end: '18:00' }],
        }),
    });
    const { user } = renderAt('#/configuracoes');

    expect(await screen.findByText('Limpeza de pele')).toBeVisible();
    expect(screen.getByText(/Somente proprietários e administradores/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Novo serviço' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Editar/ })).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Horário de atendimento' }));
    expect(await screen.findByRole('checkbox', { name: 'Segunda-feira' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Salvar horários' })).toBeNull();
  });

  it('saves business hours and shows overlap errors from the API', async () => {
    const api = mockApi({
      'GET /api/me': SIGNED_IN,
      'GET /api/services': () => json(200, { services: [] }),
      'GET /api/locations': () => json(200, { locations: [] }),
      'GET /api/business-hours': () => json(200, { timezone: 'America/Sao_Paulo', intervals: [] }),
      'PUT /api/business-hours': [
        () => validationError('intervals', 'Os intervalos de segunda-feira se sobrepõem.'),
        () => json(200, { timezone: 'America/Sao_Paulo', intervals: [] }),
      ],
    });
    const { user } = renderAt('#/configuracoes');

    await user.click(await screen.findByRole('tab', { name: 'Horário de atendimento' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Segunda-feira' }));
    await user.click(screen.getByRole('button', { name: 'Salvar horários' }));

    expect(await screen.findByText('Os intervalos de segunda-feira se sobrepõem.')).toBeVisible();
    expect(api.callsTo('PUT', '/api/business-hours')[0]?.body).toEqual({
      intervals: [{ weekday: 1, start: '09:00', end: '18:00' }],
    });
  });
});

describe('agenda page', () => {
  function agendaRoutes(postResponses: (() => Response)[]) {
    return {
      'GET /api/me': SIGNED_IN,
      'GET /api/appointments': () => json(200, { appointments: [] }),
      'GET /api/customers': () => json(200, { customers: [CUSTOMER] }),
      'GET /api/services': () => json(200, { services: [SERVICE] }),
      'GET /api/availability/slots': () =>
        json(200, { timezone: 'America/Sao_Paulo', slots: SLOTS }),
      'POST /api/appointments': postResponses,
    };
  }

  async function fillBooking(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Novo agendamento' }));
    const dialog = await screen.findByRole('dialog', { name: 'Novo agendamento' });
    await user.selectOptions(await within(dialog).findByLabelText('Cliente'), CUSTOMER.id);
    await user.selectOptions(within(dialog).getByLabelText('Serviço'), SERVICE.id);
    expect(within(dialog).getByLabelText('Local')).toHaveValue(LOCATION.id);
    await within(dialog).findByRole('option', { name: '09:30' });
    await user.selectOptions(within(dialog).getByLabelText('Horário'), SLOTS[1]?.startsAt ?? '');
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar agendamento' }));
    return dialog;
  }

  it('books a slot returned by the availability API', async () => {
    const api = mockApi(agendaRoutes([() => json(201, { appointment: APPOINTMENT })]));
    const { user } = renderAt('#/agenda');

    await fillBooking(user);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.callsTo('POST', '/api/appointments')[0]?.body).toEqual({
      customerId: CUSTOMER.id,
      serviceId: SERVICE.id,
      locationId: LOCATION.id,
      startsAt: SLOTS[1]?.startsAt,
      notes: '',
    });
    expect(await screen.findByText('Agendamento criado')).toBeVisible();
  });

  it('refreshes availability when the slot was taken in the meantime', async () => {
    const api = mockApi(
      agendaRoutes([() => json(409, { error: { code: 'SLOT_UNAVAILABLE', message: 'taken' } })]),
    );
    const { user } = renderAt('#/agenda');

    const dialog = await fillBooking(user);

    expect(
      await within(dialog).findByText('Este horário acabou de ficar indisponível. Escolha outro.'),
    ).toBeVisible();
    await waitFor(() => expect(api.callsTo('GET', '/api/availability/slots')).toHaveLength(2));
    expect(within(dialog).getByLabelText('Horário')).toHaveValue('');
    expect(within(dialog).getByRole('option', { name: '09:30' })).toBeInTheDocument();
  });

  it('opens on the next day with free times and explains closed days', async () => {
    const api = mockApi({
      ...agendaRoutes([]),
      'GET /api/business-hours': () =>
        json(200, {
          timezone: 'America/Sao_Paulo',
          intervals: [{ weekday: 1, start: '09:00', end: '18:00' }],
        }),
    });
    const { user } = renderAt('#/agenda');

    await user.click(await screen.findByRole('button', { name: 'Novo agendamento' }));
    const dialog = await screen.findByRole('dialog', { name: 'Novo agendamento' });
    await user.selectOptions(within(dialog).getByLabelText('Serviço'), SERVICE.id);

    expect(await within(dialog).findByRole('option', { name: '09:00' })).toBeInTheDocument();
    const dateField = within(dialog).getByLabelText('Data');
    expect(dateField).toHaveValue('2026-12-14');
    expect(within(dialog).getByText('segunda-feira, 14 de dezembro')).toBeVisible();
    expect(api.callsTo('GET', '/api/availability/slots')).toHaveLength(1);

    fireEvent.change(dateField, { target: { value: '2026-12-15' } });
    expect(await within(dialog).findByText('Fechado neste dia')).toBeVisible();
    expect(within(dialog).getByText('Não há horário de atendimento às terças.')).toBeVisible();
    expect(within(dialog).getByLabelText('Horário')).toBeDisabled();

    fireEvent.change(dateField, { target: { value: '2026-12-14' } });
    expect(await within(dialog).findByRole('option', { name: '09:30' })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Horário')).toBeEnabled();
  });

  it('previews a recurring series and books only the dates kept selected', async () => {
    const occurrence = (localDate: string, status: string) => ({
      startsAt: `${localDate}T12:00:00.000Z`,
      endsAt: `${localDate}T13:00:00.000Z`,
      localDate,
      localTime: '09:00',
      status,
    });
    const api = mockApi({
      ...agendaRoutes([]),
      'POST /api/appointments/series/preview': () =>
        json(200, {
          timezone: 'America/Sao_Paulo',
          occurrences: [
            occurrence('2026-12-15', 'available'),
            occurrence('2026-12-31', 'conflict'),
            occurrence('2027-01-14', 'available'),
            occurrence('2027-02-02', 'available'),
          ],
        }),
      'POST /api/appointments/series': () =>
        json(201, {
          appointments: [APPOINTMENT, APPOINTMENT],
          skipped: [{ startsAt: '2027-02-02T12:00:00.000Z', code: 'SLOT_UNAVAILABLE' }],
        }),
    });
    const { user } = renderAt('#/agenda');

    await user.click(await screen.findByRole('button', { name: 'Novo agendamento' }));
    const dialog = await screen.findByRole('dialog', { name: 'Novo agendamento' });
    await user.selectOptions(await within(dialog).findByLabelText('Cliente'), CUSTOMER.id);
    await user.selectOptions(within(dialog).getByLabelText('Serviço'), SERVICE.id);
    await within(dialog).findByRole('option', { name: '09:00' });
    await user.click(within(dialog).getByRole('checkbox', { name: /Repetir em vários dias/ }));

    await user.click(within(dialog).getByRole('button', { name: 'Ver datas' }));
    expect(within(dialog).getByText('Escolha ao menos um dia da semana.')).toBeVisible();
    expect(api.callsTo('POST', '/api/appointments/series/preview')).toHaveLength(0);

    await user.click(within(dialog).getByRole('button', { name: 'Terça-feira' }));
    await user.click(within(dialog).getByRole('button', { name: 'Quinta-feira' }));
    await user.type(within(dialog).getByLabelText('Horário'), '09:00');
    await user.type(within(dialog).getByLabelText(/Sessões por mês/), '2');
    await user.type(within(dialog).getByLabelText('Durante quantos meses'), '2');
    await user.click(within(dialog).getByRole('button', { name: 'Ver datas' }));

    expect(await within(dialog).findByText('4 datas · 3 livres · 3 selecionadas')).toBeVisible();
    expect(api.callsTo('POST', '/api/appointments/series/preview')[0]?.body).toEqual({
      serviceId: SERVICE.id,
      locationId: LOCATION.id,
      startDate: '2026-12-14',
      time: '09:00',
      weekdays: [2, 4],
      sessionsPerMonth: 2,
      months: 2,
      sessions: null,
    });
    const checkboxes = within(dialog).getAllByRole('checkbox', { name: /às 09:00/ });
    expect(checkboxes[1]).toBeDisabled();
    await user.click(checkboxes[2] as HTMLElement);

    await user.click(within(dialog).getByRole('button', { name: 'Agendar 2 sessões' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.callsTo('POST', '/api/appointments/series')[0]?.body).toEqual({
      customerId: CUSTOMER.id,
      serviceId: SERVICE.id,
      locationId: LOCATION.id,
      occurrences: ['2026-12-15T12:00:00.000Z', '2027-02-02T12:00:00.000Z'],
      notes: '',
    });
    expect(api.callsTo('POST', '/api/appointments')).toHaveLength(0);
    expect(await screen.findByText('2 sessões agendadas')).toBeVisible();
    expect(screen.getByText('1 data ficou indisponível e não foi agendada.')).toBeVisible();
  });
});

describe('assistant page', () => {
  it('explains when the assistant is not configured and disables the composer', async () => {
    mockApi({
      'GET /api/me': SIGNED_IN,
      'GET /api/assistant/status': () => json(200, { configured: false, model: null }),
      'GET /api/conversations': () => json(200, { conversations: [CONVERSATION] }),
      [`GET /api/conversations/${CONVERSATION.id}`]: () =>
        json(200, { conversation: CONVERSATION, messages: [] }),
    });
    renderAt('#/atendimento');

    expect(await screen.findByText(/não está configurado neste servidor/)).toBeVisible();
    expect(await screen.findByLabelText('Mensagem do cliente')).toBeDisabled();
  });

  it('sends the customer message and shows the reply and the booking event', async () => {
    const api = mockApi({
      'GET /api/me': SIGNED_IN,
      'GET /api/assistant/status': () => json(200, { configured: true, model: 'gpt-6.1-terra' }),
      'GET /api/conversations': () => json(200, { conversations: [CONVERSATION] }),
      [`GET /api/conversations/${CONVERSATION.id}`]: () =>
        json(200, { conversation: CONVERSATION, messages: [] }),
      [`POST /api/conversations/${CONVERSATION.id}/messages`]: () =>
        json(200, {
          conversation: { ...CONVERSATION, customer: { id: CUSTOMER.id, fullName: 'Ana Souza' } },
          messages: [
            {
              id: 'm1',
              role: 'customer',
              content: 'Pode confirmar?',
              createdAt: '2026-12-11T12:00:00Z',
            },
            {
              id: 'm2',
              role: 'event',
              content: 'Agendamento criado',
              createdAt: '2026-12-11T12:00:05Z',
              event: {
                type: 'appointment_created',
                appointmentId: APPOINTMENT.id,
                startsAt: APPOINTMENT.startsAt,
              },
            },
            {
              id: 'm3',
              role: 'assistant',
              content: 'Prontinho, está agendado!',
              createdAt: '2026-12-11T12:00:06Z',
            },
          ],
        }),
    });
    const { user } = renderAt('#/atendimento');

    const composer = await screen.findByLabelText('Mensagem do cliente');
    await waitFor(() => expect(composer).toBeEnabled());
    await user.type(composer, 'Pode confirmar?{Enter}');

    expect(await screen.findByText('Prontinho, está agendado!')).toBeVisible();
    expect(screen.getByText(/Agendamento criado no sistema/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'ver na agenda' })).toHaveAttribute('href', '#/agenda');
    expect(screen.getByRole('heading', { name: 'Ana Souza' })).toBeVisible();
    expect(api.callsTo('POST', `/api/conversations/${CONVERSATION.id}/messages`)[0]?.body).toEqual({
      content: 'Pode confirmar?',
    });
  });

  it('shows the handoff state and hands the conversation back to the AI', async () => {
    const handoff = {
      ...CONVERSATION,
      status: 'handoff' as const,
      handoffReason: 'Cliente pediu um humano',
    };
    const api = mockApi({
      'GET /api/me': SIGNED_IN,
      'GET /api/assistant/status': () => json(200, { configured: true, model: 'gpt-6.1-terra' }),
      'GET /api/conversations': () => json(200, { conversations: [handoff] }),
      [`GET /api/conversations/${CONVERSATION.id}`]: () =>
        json(200, { conversation: handoff, messages: [] }),
      [`POST /api/conversations/${CONVERSATION.id}/resume`]: () =>
        json(200, { conversation: CONVERSATION }),
    });
    const { user } = renderAt('#/atendimento');

    expect(
      await screen.findByText(/A IA pausou este atendimento: Cliente pediu um humano/),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Devolver para a IA' }));

    expect(await screen.findByText('IA atendendo')).toBeVisible();
    expect(api.callsTo('POST', `/api/conversations/${CONVERSATION.id}/resume`)).toHaveLength(1);
  });

  it('restores the draft when the assistant is still busy', async () => {
    mockApi({
      'GET /api/me': SIGNED_IN,
      'GET /api/assistant/status': () => json(200, { configured: true, model: 'gpt-6.1-terra' }),
      'GET /api/conversations': () => json(200, { conversations: [CONVERSATION] }),
      [`GET /api/conversations/${CONVERSATION.id}`]: () =>
        json(200, { conversation: CONVERSATION, messages: [] }),
      [`POST /api/conversations/${CONVERSATION.id}/messages`]: () =>
        json(409, { error: { code: 'CONVERSATION_BUSY', message: 'busy' } }),
    });
    const { user } = renderAt('#/atendimento');

    const composer = await screen.findByLabelText('Mensagem do cliente');
    await waitFor(() => expect(composer).toBeEnabled());
    await user.type(composer, 'Olá{Enter}');

    expect(await screen.findByText('Aguarde a resposta anterior do assistente.')).toBeVisible();
    expect(composer).toHaveValue('Olá');
  });
});
