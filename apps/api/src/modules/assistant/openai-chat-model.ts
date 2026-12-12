import OpenAI, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  AuthenticationError,
  BadRequestError,
  NotFoundError,
  PermissionDeniedError,
  RateLimitError,
} from 'openai';
import type {
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionMessageParam,
} from 'openai/resources/chat/completions';
import type { AssistantConfig } from '../../config/env.js';
import { logger } from '../../shared/logger.js';
import { AssistantError, type ChatMessage, type ChatModel } from './chat-model.js';

const MAX_RETRIES = 2;

function toOpenAiMessage(message: ChatMessage): ChatCompletionMessageParam {
  switch (message.role) {
    case 'system':
    case 'user':
      return { role: message.role, content: message.content };
    case 'tool':
      return { role: 'tool', tool_call_id: message.toolCallId, content: message.content };
    case 'assistant':
      return {
        role: 'assistant',
        content: message.content,
        ...(message.toolCalls && message.toolCalls.length > 0
          ? {
              tool_calls: message.toolCalls.map((call) => ({
                id: call.id,
                type: 'function' as const,
                function: { name: call.name, arguments: call.arguments },
              })),
            }
          : {}),
      };
  }
}

/** Maps SDK errors to stable API errors. Logs status and type only, never message content. */
function toAssistantError(error: unknown): AssistantError {
  const details =
    error instanceof APIError
      ? { status: error.status, type: error.type, code: error.code, requestId: error.requestID }
      : { type: error instanceof Error ? error.name : typeof error };
  logger.warn('OpenAI request failed', details);

  if (error instanceof APIConnectionTimeoutError) {
    return new AssistantError('ASSISTANT_TIMEOUT', 'The AI provider took too long to respond.');
  }
  if (error instanceof RateLimitError) {
    return error.type === 'insufficient_quota' || error.code === 'insufficient_quota'
      ? new AssistantError('ASSISTANT_QUOTA_EXCEEDED', 'The AI provider quota is exhausted.')
      : new AssistantError('ASSISTANT_RATE_LIMITED', 'The AI provider is rate limiting requests.');
  }
  if (
    error instanceof AuthenticationError ||
    error instanceof PermissionDeniedError ||
    error instanceof NotFoundError ||
    error instanceof BadRequestError
  ) {
    return new AssistantError(
      'ASSISTANT_MISCONFIGURED',
      'The AI provider rejected the request. Check OPENAI_API_KEY and OPENAI_MODEL.',
    );
  }
  if (error instanceof APIConnectionError) {
    return new AssistantError('ASSISTANT_UNAVAILABLE', 'Could not reach the AI provider.');
  }
  return new AssistantError('ASSISTANT_UNAVAILABLE', 'The AI provider failed to respond.');
}

export function createOpenAiChatModel(
  config: AssistantConfig & { apiKey: string },
  client: OpenAI = new OpenAI({
    apiKey: config.apiKey,
    timeout: config.timeoutMs,
    maxRetries: MAX_RETRIES,
  }),
): ChatModel {
  return {
    model: config.model,
    async complete({ messages, tools }) {
      const params: ChatCompletionCreateParamsNonStreaming = {
        model: config.model,
        messages: messages.map(toOpenAiMessage),
        tools: tools.map((tool) => ({
          type: 'function',
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
            strict: true,
          },
        })),
        tool_choice: 'auto',
        max_completion_tokens: config.maxCompletionTokens,
        store: false,
        ...(config.reasoningEffort ? { reasoning_effort: config.reasoningEffort } : {}),
      };

      let completion;
      try {
        completion = await client.chat.completions.create(params);
      } catch (error) {
        throw toAssistantError(error);
      }

      const message = completion.choices[0]?.message;
      if (!message) {
        throw new AssistantError('ASSISTANT_UNAVAILABLE', 'The AI provider returned no answer.');
      }
      return {
        content: message.content,
        toolCalls: (message.tool_calls ?? []).flatMap((call) =>
          call.type === 'function'
            ? [{ id: call.id, name: call.function.name, arguments: call.function.arguments }]
            : [],
        ),
      };
    },
  };
}
