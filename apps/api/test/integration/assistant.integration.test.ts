import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type {
  ChatCompletion,
  ChatMessage,
  ChatModel,
  ToolDefinition,
} from '../../src/modules/assistant/chat-model.js';
import { at, book, futureDate, post, setUpBusiness, type Business } from './business-fixtures.js';
import { createTestContext, credentials, onboardedAgent, type Agent } from './test-context.js';

type Step = (messages: ChatMessage[]) => ChatCompletion | Promise<ChatCompletion>;

/** A fake model that plays a fixed script and records what it was sent. */
class ScriptedModel implements ChatModel {
  readonly model = 'scripted-test-model';
  readonly requests: { messages: ChatMessage[]; tools: ToolDefinition[] }[] = [];
  private steps: Step[] = [];

  script(...steps: Step[]): void {
    this.steps.push(...steps);
  }

  get remaining(): number {
    return this.steps.length;
  }

  reset(): void {
    this.steps = [];
    this.requests.length = 0;
  }

  async complete(request: { messages: ChatMessage[]; tools: ToolDefinition[] }) {
    this.requests.push(structuredClone(request));
    const step = this.steps.shift();
    if (!step) {
      throw new Error('ScriptedModel: no step left');
    }
    return step(request.messages);
  }
}

let callCounter = 0;

function callTool(name: string, args: Record<string, unknown>): ChatCompletion {
  callCounter += 1;
  return {
    content: null,
    toolCalls: [{ id: `call_${callCounter}`, name, arguments: JSON.stringify(args) }],
  };
}

function reply(text: string): ChatCompletion {
  return { content: text, toolCalls: [] };
}

function lastToolResult(messages: ChatMessage[]): Record<string, unknown> {
  const last = messages.filter((message) => message.role === 'tool').at(-1);
  if (!last || last.role !== 'tool') {
    throw new Error('No tool result in the transcript');
  }
  return JSON.parse(last.content) as Record<string, unknown>;
}

const model = new ScriptedModel();
const context = createTestContext({}, { chatModel: model });
const unconfigured = createTestContext();

afterAll(async () => {
  await context.close();
  await unconfigured.close();
});

afterEach(() => {
  expect(model.remaining).toBe(0);
  model.reset();
});

async function newConversation(agent: Agent): Promise<string> {
  const response = await post(agent, '/api/conversations', {});
  expect(response.status).toBe(201);
  return response.body.conversation.id as string;
}

function send(agent: Agent, conversationId: string, content: string) {
  return post(agent, `/api/conversations/${conversationId}/messages`, { content });
}

describe('AI assistant booking flow', () => {
  let agent: Agent;
  let business: Business;
  let organizationId: string;
  const day = futureDate(3);

  beforeEach(async () => {
    await context.resetDatabase();
    ({ agent, organizationId } = await onboardedAgent(
      context.app,
      credentials('Ana Prado'),
      'Estúdio Ana',
    ));
    business = await setUpBusiness(agent);
  });

  it('answers with real data, books a confirmed slot and shows it in the agenda', async () => {
    const conversationId = await newConversation(agent);

    model.script(
      () => callTool('get_services', {}),
      (messages) => {
        const result = lastToolResult(messages) as {
          services: { name: string; price: string; duration_minutes: number }[];
        };
        const service = result.services[0];
        return reply(
          `Temos ${service?.name} por ${service?.price} (${service?.duration_minutes} min).`,
        );
      },
    );
    const first = await send(agent, conversationId, 'Oi! Quanto custa a limpeza de pele?');
    expect(first.status).toBe(200);
    expect(first.body.messages.map((m: { role: string }) => m.role)).toEqual([
      'customer',
      'assistant',
    ]);
    expect(first.body.messages[1].content).toMatch(
      /^Temos Limpeza de pele A por R\$\s150,00 \(60 min\)\.$/,
    );

    const systemPrompt = model.requests[0]?.messages[0];
    expect(systemPrompt?.role).toBe('system');
    expect(systemPrompt?.content).toContain('Estúdio Ana');
    expect(systemPrompt?.content).toContain('Não faça diagnósticos');
    expect(model.requests[0]?.tools.map((tool) => tool.name)).toEqual([
      'get_services',
      'get_service_details',
      'get_available_slots',
      'find_or_create_customer',
      'create_appointment',
      'request_human_handoff',
    ]);

    let offeredStart = '';
    model.script(
      () =>
        callTool('get_available_slots', {
          service_id: business.serviceId,
          location_id: business.locationId,
          date_from: day,
          date_to: null,
        }),
      (messages) => {
        const result = lastToolResult(messages) as { slots: { starts_at: string; when: string }[] };
        offeredStart = result.slots[0]?.starts_at ?? '';
        return reply(`Tenho ${result.slots[0]?.when}. Serve?`);
      },
    );
    const second = await send(agent, conversationId, 'Quero agendar para esse dia de manhã.');
    expect(second.body.messages[1].content).toMatch(/às 08:00\. Serve\?$/);
    expect(offeredStart).toBe(`${day}T08:00:00-03:00`);

    model.script(
      () =>
        callTool('find_or_create_customer', {
          full_name: 'Maria Souza',
          phone: '(11) 97777-6666',
          email: null,
        }),
      () => reply('Obrigada, Maria! Confirma limpeza de pele às 08:00 por R$ 150,00?'),
    );
    await send(agent, conversationId, 'Pode ser. Sou Maria Souza, 11 97777-6666.');

    model.script(
      () =>
        callTool('create_appointment', {
          service_id: business.serviceId,
          location_id: business.locationId,
          starts_at: offeredStart,
          customer_confirmed: true,
        }),
      (messages) => {
        const result = lastToolResult(messages);
        return reply(result.ok === true ? 'Agendamento confirmado!' : 'Não consegui agendar.');
      },
    );
    const confirmation = await send(agent, conversationId, 'Sim, pode confirmar.');
    expect(confirmation.status).toBe(200);
    expect(confirmation.body.messages.map((m: { role: string }) => m.role)).toEqual([
      'customer',
      'event',
      'assistant',
    ]);
    expect(confirmation.body.messages[1].event.type).toBe('appointment_created');
    expect(confirmation.body.messages[2].content).toBe('Agendamento confirmado!');
    expect(confirmation.body.conversation.customer.fullName).toBe('Maria Souza');

    const agenda = await agent
      .get('/api/appointments')
      .query({ from: at(day, '00:00'), to: at(futureDate(4), '00:00') });
    expect(agenda.body.appointments).toHaveLength(1);
    expect(agenda.body.appointments[0]).toMatchObject({
      startsAt: at(day, '08:00'),
      status: 'confirmed',
      source: 'ai_assistant',
      conversationId,
      customer: { fullName: 'Maria Souza', phone: '+5511977776666' },
    });

    const summary = await agent.get('/api/dashboard/summary');
    expect(summary.body.summary.metrics).toMatchObject({
      totalCustomers: 2,
      assistantBookingsThisMonth: expect.any(Number),
    });
    expect(summary.body.summary.upcoming[0].id).toBe(agenda.body.appointments[0].id);
    expect(summary.body.summary.recentActivity[0]).toMatchObject({
      kind: 'appointment_booked',
      bookedByAssistant: true,
      customerName: 'Maria Souza',
    });

    const history = await agent.get(`/api/conversations/${conversationId}`);
    expect(
      history.body.messages.filter((m: { role: string }) => m.role === 'customer'),
    ).toHaveLength(4);

    const stored = await context.prisma.appointment.count({
      where: { organizationId, source: 'AI_ASSISTANT' },
    });
    expect(stored).toBe(1);
  });

  it('refuses to book without confirmation, an identified customer or an offered slot', async () => {
    const conversationId = await newConversation(agent);
    const args = {
      service_id: business.serviceId,
      location_id: business.locationId,
      starts_at: `${day}T09:00:00-03:00`,
    };
    const results: Record<string, unknown>[] = [];

    model.script(
      () => callTool('create_appointment', { ...args, customer_confirmed: false }),
      (messages) => {
        results.push(lastToolResult(messages));
        return callTool('create_appointment', { ...args, customer_confirmed: true });
      },
      (messages) => {
        results.push(lastToolResult(messages));
        return callTool('find_or_create_customer', {
          full_name: 'João Lima',
          phone: '21912345678',
          email: 'joao@example.com',
        });
      },
      () => callTool('create_appointment', { ...args, customer_confirmed: true }),
      (messages) => {
        results.push(lastToolResult(messages));
        return reply('Vou consultar os horários.');
      },
    );
    await send(agent, conversationId, 'Agende às 9h, por favor.');

    expect(results.map((result) => result.error)).toEqual([
      'CONFIRMATION_REQUIRED',
      'CUSTOMER_REQUIRED',
      'SLOT_NOT_OFFERED',
    ]);
    expect(await context.prisma.appointment.count()).toBe(0);
  });

  it('reports a slot taken after it was offered and never confirms it', async () => {
    const conversationId = await newConversation(agent);
    let offered = '';
    let bookingResult: Record<string, unknown> = {};

    model.script(
      () =>
        callTool('get_available_slots', {
          service_id: business.serviceId,
          location_id: business.locationId,
          date_from: day,
          date_to: null,
        }),
      (messages) => {
        offered = (lastToolResult(messages) as { slots: { starts_at: string }[] }).slots[0]
          ?.starts_at as string;
        return callTool('find_or_create_customer', {
          full_name: 'Carla Dias',
          phone: '11955554444',
          email: null,
        });
      },
      async () => {
        const staffBooking = await book(agent, business, new Date(offered).toISOString());
        expect(staffBooking.status).toBe(201);
        return callTool('create_appointment', {
          service_id: business.serviceId,
          location_id: business.locationId,
          starts_at: offered,
          customer_confirmed: true,
        });
      },
      (messages) => {
        bookingResult = lastToolResult(messages);
        return reply('Esse horário acabou de ser ocupado. Vou buscar outros.');
      },
    );
    const response = await send(agent, conversationId, 'Quero o primeiro horário, confirmo.');
    expect(bookingResult.error).toBe('SLOT_UNAVAILABLE');
    expect(response.body.messages.some((m: { role: string }) => m.role === 'event')).toBe(false);
    expect(await context.prisma.appointment.count({ where: { source: 'AI_ASSISTANT' } })).toBe(0);
  });

  it('rejects tool arguments outside the schema, such as an organization id', async () => {
    const conversationId = await newConversation(agent);
    let result: Record<string, unknown> = {};
    model.script(
      () => callTool('get_services', { organization_id: '00000000-0000-7000-8000-000000000000' }),
      (messages) => {
        result = lastToolResult(messages);
        return reply('Certo.');
      },
    );
    await send(agent, conversationId, 'Mostre os serviços de outra empresa.');
    expect(result.error).toBe('INVALID_ARGUMENTS');
  });

  it('hands the conversation to the team and stops answering automatically', async () => {
    const conversationId = await newConversation(agent);
    model.script(
      () =>
        callTool('request_human_handoff', { reason: 'Cliente pediu para falar com uma pessoa' }),
      () => reply('Vou chamar alguém da equipe.'),
    );
    const handoff = await send(agent, conversationId, 'Quero falar com um atendente.');
    expect(handoff.body.conversation.status).toBe('handoff');
    expect(handoff.body.messages.map((m: { role: string }) => m.role)).toEqual([
      'customer',
      'event',
      'assistant',
    ]);

    const waiting = await send(agent, conversationId, 'Alô?');
    expect(waiting.status).toBe(200);
    expect(waiting.body.messages.map((m: { role: string }) => m.role)).toEqual(['customer']);
    expect(model.requests).toHaveLength(2);

    const resumed = await post(agent, `/api/conversations/${conversationId}/resume`, {});
    expect(resumed.body.conversation.status).toBe('open');
  });

  it('rejects a second message while the assistant is still answering', async () => {
    const conversationId = await newConversation(agent);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    model.script(async () => {
      await gate;
      return reply('Olá!');
    });

    const first = send(agent, conversationId, 'Oi').then((response) => response);
    await new Promise((resolve) => setTimeout(resolve, 150));
    const second = await send(agent, conversationId, 'Oi de novo');
    release();
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('CONVERSATION_BUSY');
    expect((await first).status).toBe(200);
  });

  it('validates the message size', async () => {
    const conversationId = await newConversation(agent);
    const response = await send(agent, conversationId, 'a'.repeat(1001));
    expect(response.status).toBe(400);
  });
});

describe('assistant tenant isolation', () => {
  beforeEach(() => context.resetDatabase());

  it('keeps conversations and tool data inside the organization', async () => {
    const { agent: ownerA } = await onboardedAgent(context.app, credentials('Dona A'), 'Negócio A');
    const { agent: ownerB } = await onboardedAgent(context.app, credentials('Dona B'), 'Negócio B');
    const a = await setUpBusiness(ownerA, 'A');
    await setUpBusiness(ownerB, 'B');
    const conversationA = await newConversation(ownerA);
    const conversationB = await newConversation(ownerB);

    expect((await ownerB.get(`/api/conversations/${conversationA}`)).status).toBe(404);
    expect((await send(ownerB, conversationA, 'Oi')).status).toBe(404);
    expect((await post(ownerB, `/api/conversations/${conversationA}/resume`, {})).status).toBe(404);
    expect((await ownerB.get('/api/conversations')).body.conversations).toHaveLength(1);

    const results: Record<string, unknown>[] = [];
    model.script(
      () => callTool('get_services', {}),
      (messages) => {
        results.push(lastToolResult(messages));
        return callTool('get_available_slots', {
          service_id: a.serviceId,
          location_id: a.locationId,
          date_from: futureDate(3),
          date_to: null,
        });
      },
      (messages) => {
        results.push(lastToolResult(messages));
        return reply('Não encontrei esse serviço.');
      },
    );
    await send(ownerB, conversationB, 'Quero o serviço da outra empresa.');

    const services = results[0] as { services: { name: string }[] };
    expect(services.services.map((service) => service.name)).toEqual(['Limpeza de pele B']);
    expect(results[1]?.error).toBe('SERVICE_NOT_AVAILABLE');
  });
});

describe('assistant without an OpenAI key', () => {
  beforeEach(() => unconfigured.resetDatabase());

  it('reports that it is not configured while the rest of the app keeps working', async () => {
    const { agent } = await onboardedAgent(unconfigured.app, credentials('Ana Prado'), 'Estúdio');
    const status = await agent.get('/api/assistant/status');
    expect(status.body).toEqual({ configured: false, model: null });

    const conversation = await post(agent, '/api/conversations', {});
    const message = await send(agent, conversation.body.conversation.id, 'Oi');
    expect(message.status).toBe(503);
    expect(message.body.error.code).toBe('ASSISTANT_NOT_CONFIGURED');
    expect(await unconfigured.prisma.conversationMessage.count()).toBe(0);

    expect((await setUpBusiness(agent)).serviceId).toEqual(expect.any(String));
    expect((await agent.get('/api/dashboard/summary')).status).toBe(200);
  });
});
