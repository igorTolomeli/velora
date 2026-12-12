import {
  APIConnectionTimeoutError,
  AuthenticationError,
  RateLimitError,
  type default as OpenAI,
} from 'openai';
import { describe, expect, it } from 'vitest';
import { buildSystemPrompt } from './assistant.prompt.js';
import { toChatHistory } from './assistant.service.js';
import { ASSISTANT_TOOLS } from './assistant.tools.js';
import type { StoredMessage } from './conversation.service.js';
import { toVisibleMessage } from './conversation.service.js';
import { createOpenAiChatModel } from './openai-chat-model.js';

function row(partial: Partial<StoredMessage> & Pick<StoredMessage, 'role'>): StoredMessage {
  return {
    id: crypto.randomUUID(),
    content: '',
    toolCalls: null,
    toolCallId: null,
    toolName: null,
    createdAt: new Date('2026-12-14T12:00:00Z'),
    ...partial,
  };
}

/** Recursively checks the rules of OpenAI strict function schemas. */
function assertStrict(schema: Record<string, unknown>, path: string): void {
  if (schema.type === 'object') {
    const properties = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
    expect(schema.additionalProperties, `${path}.additionalProperties`).toBe(false);
    expect([...((schema.required as string[]) ?? [])].sort(), `${path}.required`).toEqual(
      Object.keys(properties).sort(),
    );
    for (const [key, value] of Object.entries(properties)) {
      assertStrict(value, `${path}.${key}`);
    }
  }
  for (const option of (schema.anyOf as Record<string, unknown>[] | undefined) ?? []) {
    assertStrict(option, `${path}.anyOf`);
  }
  expect(schema, path).not.toHaveProperty('$schema');
}

describe('assistant tool definitions', () => {
  it('are valid strict-mode JSON schemas without tenant parameters', () => {
    for (const tool of ASSISTANT_TOOLS) {
      assertStrict(tool.parameters, tool.name);
      expect(JSON.stringify(tool.parameters)).not.toMatch(/organization/i);
      expect(tool.description.length).toBeGreaterThan(20);
    }
  });
});

describe('toChatHistory', () => {
  it('starts at a customer message and pairs every tool call with a result', () => {
    const history = toChatHistory([
      row({ role: 'TOOL', toolCallId: 'orphan', content: '{}' }),
      row({ role: 'CUSTOMER', content: 'Oi' }),
      row({
        role: 'ASSISTANT',
        toolCalls: [
          { id: 'a', name: 'get_services', arguments: '{}' },
          { id: 'b', name: 'get_services', arguments: '{}' },
        ],
      }),
      row({ role: 'TOOL', toolCallId: 'a', toolName: 'get_services', content: '{"ok":true}' }),
      row({ role: 'CUSTOMER', content: 'Olá?' }),
      row({ role: 'ASSISTANT', content: 'Olá!' }),
    ]);

    expect(history).toEqual([
      { role: 'user', content: 'Oi' },
      {
        role: 'assistant',
        content: null,
        toolCalls: [
          { id: 'a', name: 'get_services', arguments: '{}' },
          { id: 'b', name: 'get_services', arguments: '{}' },
        ],
      },
      { role: 'tool', toolCallId: 'a', content: '{"ok":true}' },
      { role: 'tool', toolCallId: 'b', content: '{"ok":false,"error":"INTERRUPTED"}' },
      { role: 'user', content: 'Olá?' },
      { role: 'assistant', content: 'Olá!' },
    ]);
  });
});

describe('toVisibleMessage', () => {
  it('hides tool traffic except successful bookings and handoffs', () => {
    expect(toVisibleMessage(row({ role: 'ASSISTANT', content: '' }))).toBeNull();
    expect(
      toVisibleMessage(row({ role: 'TOOL', toolName: 'get_services', content: '{"ok":true}' })),
    ).toBeNull();
    expect(
      toVisibleMessage(
        row({ role: 'TOOL', toolName: 'create_appointment', content: '{"ok":false}' }),
      ),
    ).toBeNull();
    const booked = toVisibleMessage(
      row({
        role: 'TOOL',
        toolName: 'create_appointment',
        content: JSON.stringify({
          ok: true,
          appointment: { appointment_id: 'id-1', when: 'segunda-feira, 14/12/2026 às 09:00' },
        }),
      }),
    );
    expect(booked).toMatchObject({
      role: 'event',
      content: 'Agendamento criado: segunda-feira, 14/12/2026 às 09:00',
      event: { type: 'appointment_created', appointmentId: 'id-1' },
    });
  });
});

describe('buildSystemPrompt', () => {
  it('includes the business, local time and the safety rules', () => {
    const prompt = buildSystemPrompt({
      organizationName: 'Clínica Sol',
      timeZone: 'America/Sao_Paulo',
      now: new Date('2026-12-14T15:00:00Z'),
    });
    expect(prompt).toContain('"Clínica Sol"');
    expect(prompt).toContain('segunda-feira, 14/12/2026 às 12:00');
    expect(prompt).toContain('- 2026-12-15: terça-feira, 15/12/2026 (amanhã)');
    expect(prompt).toContain('Não faça diagnósticos');
    expect(prompt).toContain('SAMU 192');
  });
});

describe('createOpenAiChatModel', () => {
  const config = {
    apiKey: 'sk-test',
    model: 'gpt-6.1-terra',
    timeoutMs: 1000,
    maxCompletionTokens: 500,
    reasoningEffort: 'low' as const,
  };

  function fakeClient(create: (params: unknown) => Promise<unknown>): OpenAI {
    return { chat: { completions: { create } } } as unknown as OpenAI;
  }

  it('sends strict tools and parses tool calls', async () => {
    let sent: Record<string, unknown> = {};
    const chatModel = createOpenAiChatModel(
      config,
      fakeClient(async (params) => {
        sent = params as Record<string, unknown>;
        return {
          choices: [
            {
              message: {
                content: null,
                tool_calls: [
                  {
                    id: 'c1',
                    type: 'function',
                    function: { name: 'get_services', arguments: '{}' },
                  },
                ],
              },
            },
          ],
        };
      }),
    );

    const result = await chatModel.complete({
      messages: [{ role: 'user', content: 'Oi' }],
      tools: ASSISTANT_TOOLS,
    });
    expect(result).toEqual({
      content: null,
      toolCalls: [{ id: 'c1', name: 'get_services', arguments: '{}' }],
    });
    expect(sent).toMatchObject({
      model: 'gpt-6.1-terra',
      max_completion_tokens: 500,
      reasoning_effort: 'low',
      store: false,
    });
    expect((sent.tools as { function: { strict: boolean } }[])[0]?.function.strict).toBe(true);
  });

  it.each([
    [new APIConnectionTimeoutError(), 'ASSISTANT_TIMEOUT', 504],
    [
      new RateLimitError(429, { code: 'rate_limit_exceeded' }, 'slow down', new Headers()),
      'ASSISTANT_RATE_LIMITED',
      429,
    ],
    [
      new RateLimitError(429, { code: 'insufficient_quota' }, 'quota', new Headers()),
      'ASSISTANT_QUOTA_EXCEEDED',
      503,
    ],
    [
      new RateLimitError(
        429,
        { type: 'insufficient_quota', code: 'credit_balance_exhausted' },
        'no credit',
        new Headers(),
      ),
      'ASSISTANT_QUOTA_EXCEEDED',
      503,
    ],
    [new AuthenticationError(401, {}, 'bad key', new Headers()), 'ASSISTANT_MISCONFIGURED', 503],
    [new Error('boom'), 'ASSISTANT_UNAVAILABLE', 502],
  ])('maps provider errors (%#)', async (error, code, status) => {
    const chatModel = createOpenAiChatModel(
      config,
      fakeClient(async () => {
        throw error;
      }),
    );
    await expect(
      chatModel.complete({ messages: [{ role: 'user', content: 'Oi' }], tools: [] }),
    ).rejects.toMatchObject({ code, statusCode: status });
  });
});
