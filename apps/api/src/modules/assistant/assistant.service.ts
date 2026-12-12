import type { Prisma } from '../../generated/prisma/client.js';
import { ConflictError } from '../../shared/errors/app-error.js';
import { buildSystemPrompt } from './assistant.prompt.js';
import { ASSISTANT_TOOLS, createToolExecutor, type ToolDependencies } from './assistant.tools.js';
import { AssistantError, type ChatMessage, type ChatModel, type ToolCall } from './chat-model.js';
import {
  toVisibleMessage,
  type ConversationDto,
  type MessageDto,
  type StoredMessage,
} from './conversation.service.js';

/** Model round-trips allowed for one customer message (tool calls included). */
export const MAX_MODEL_CALLS = 6;
export const MAX_TOOL_CALLS_PER_STEP = 4;
export const MAX_CUSTOMER_MESSAGE_LENGTH = 1000;
/** Stored messages replayed to the model as context. */
export const HISTORY_WINDOW = 40;
const MAX_REPLY_LENGTH = 4000;

export const FALLBACK_REPLY =
  'Desculpe, não consegui concluir agora. Pode repetir, por favor? Se preferir, posso chamar alguém da equipe.';

export interface AssistantTenant {
  id: string;
  name: string;
  timezone: string;
}

export interface SendMessageResult {
  conversation: ConversationDto;
  messages: MessageDto[];
}

function parseToolCalls(value: Prisma.JsonValue): ToolCall[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      return [];
    }
    const { id, name, arguments: args } = item as Record<string, unknown>;
    return typeof id === 'string' && typeof name === 'string' && typeof args === 'string'
      ? [{ id, name, arguments: args }]
      : [];
  });
}

/**
 * Rebuilds a valid chat transcript from stored rows: starts at a customer message, and every
 * assistant tool call is followed by exactly one result (interrupted calls get a stub result).
 */
export function toChatHistory(rows: StoredMessage[]): ChatMessage[] {
  const start = rows.findIndex((row) => row.role === 'CUSTOMER');
  if (start === -1) {
    return [];
  }
  const history: ChatMessage[] = [];
  let pending = new Map<string, true>();

  const closePending = () => {
    for (const id of pending.keys()) {
      history.push({
        role: 'tool',
        toolCallId: id,
        content: JSON.stringify({ ok: false, error: 'INTERRUPTED' }),
      });
    }
    pending = new Map();
  };

  for (const row of rows.slice(start)) {
    if (row.role === 'TOOL') {
      if (row.toolCallId && pending.delete(row.toolCallId)) {
        history.push({ role: 'tool', toolCallId: row.toolCallId, content: row.content });
      }
      continue;
    }
    closePending();
    if (row.role === 'CUSTOMER') {
      history.push({ role: 'user', content: row.content });
      continue;
    }
    const toolCalls = parseToolCalls(row.toolCalls);
    if (toolCalls.length === 0 && row.content.trim() === '') {
      continue;
    }
    history.push({
      role: 'assistant',
      content: row.content === '' ? null : row.content,
      ...(toolCalls.length > 0 ? { toolCalls } : {}),
    });
    for (const call of toolCalls) {
      pending.set(call.id, true);
    }
  }
  closePending();
  return history;
}

export interface AssistantServiceDependencies extends ToolDependencies {
  chatModel: ChatModel | null;
  now?: () => Date;
}

export function createAssistantService(dependencies: AssistantServiceDependencies) {
  const { chatModel, conversations } = dependencies;
  const now = dependencies.now ?? (() => new Date());
  /** Conversations with a reply in progress (single API instance). */
  const busy = new Set<string>();

  function status() {
    return { configured: chatModel !== null, model: chatModel?.model ?? null };
  }

  async function generateReply(
    model: ChatModel,
    tenant: AssistantTenant,
    conversationId: string,
    created: StoredMessage[],
  ): Promise<void> {
    const currentTime = now();
    const executor = createToolExecutor(dependencies, {
      tenant: { id: tenant.id, timezone: tenant.timezone },
      conversationId,
      now: currentTime,
    });
    const system: ChatMessage = {
      role: 'system',
      content: buildSystemPrompt({
        organizationName: tenant.name,
        timeZone: tenant.timezone,
        now: currentTime,
      }),
    };
    const history = toChatHistory(
      await conversations.recentMessages(tenant.id, conversationId, HISTORY_WINDOW),
    );

    for (let step = 0; step < MAX_MODEL_CALLS; step += 1) {
      const completion = await model.complete({
        messages: [system, ...history],
        tools: ASSISTANT_TOOLS,
      });
      const toolCalls = completion.toolCalls.slice(0, MAX_TOOL_CALLS_PER_STEP);

      if (toolCalls.length === 0) {
        const text = completion.content?.trim() ?? '';
        const reply = text === '' ? FALLBACK_REPLY : text.slice(0, MAX_REPLY_LENGTH);
        created.push(
          await conversations.append(tenant.id, conversationId, {
            role: 'ASSISTANT',
            content: reply,
          }),
        );
        return;
      }

      const content = completion.content?.trim() ?? '';
      created.push(
        await conversations.append(tenant.id, conversationId, {
          role: 'ASSISTANT',
          content,
          toolCalls,
        }),
      );
      history.push({ role: 'assistant', content: content === '' ? null : content, toolCalls });

      for (const call of toolCalls) {
        const result = JSON.stringify(await executor.run(call.name, call.arguments));
        created.push(
          await conversations.append(tenant.id, conversationId, {
            role: 'TOOL',
            content: result,
            toolCallId: call.id,
            toolName: call.name,
          }),
        );
        history.push({ role: 'tool', toolCallId: call.id, content: result });
      }
    }

    created.push(
      await conversations.append(tenant.id, conversationId, {
        role: 'ASSISTANT',
        content: FALLBACK_REPLY,
      }),
    );
  }

  /**
   * Stores the customer's message and, unless the conversation is with the team, lets the
   * assistant answer. Returns the messages created by this call that the inbox should show.
   */
  async function sendMessage(
    tenant: AssistantTenant,
    conversationId: string,
    content: string,
  ): Promise<SendMessageResult> {
    const state = await conversations.getState(tenant.id, conversationId);
    if (state.status === 'CLOSED') {
      throw new ConflictError('CONVERSATION_CLOSED', 'This conversation is closed.');
    }
    if (state.status === 'OPEN' && !chatModel) {
      throw new AssistantError(
        'ASSISTANT_NOT_CONFIGURED',
        'The AI assistant is not configured. Set OPENAI_API_KEY on the server.',
      );
    }
    if (busy.has(conversationId)) {
      throw new ConflictError(
        'CONVERSATION_BUSY',
        'The assistant is still answering the previous message.',
      );
    }

    busy.add(conversationId);
    const created: StoredMessage[] = [];
    try {
      created.push(
        await conversations.append(tenant.id, conversationId, { role: 'CUSTOMER', content }),
      );
      if (state.status === 'OPEN' && chatModel) {
        await generateReply(chatModel, tenant, conversationId, created);
      }
    } finally {
      busy.delete(conversationId);
    }

    return {
      conversation: await conversations.getDto(tenant.id, conversationId),
      messages: created.flatMap((row) => toVisibleMessage(row) ?? []),
    };
  }

  return { status, sendMessage };
}

export type AssistantService = ReturnType<typeof createAssistantService>;
