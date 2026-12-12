import { AppError } from '../../shared/errors/app-error.js';

export interface ToolCall {
  id: string;
  name: string;
  /** Raw JSON produced by the model; always validated before use. */
  arguments: string;
}

export type ChatMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string | null; toolCalls?: ToolCall[] }
  | { role: 'tool'; toolCallId: string; content: string };

export interface ToolDefinition {
  name: string;
  description: string;
  /** JSON Schema compatible with OpenAI strict function calling. */
  parameters: Record<string, unknown>;
}

export interface ChatCompletion {
  content: string | null;
  toolCalls: ToolCall[];
}

/** The only way the assistant reaches a language model. Swappable for tests. */
export interface ChatModel {
  readonly model: string;
  complete(request: { messages: ChatMessage[]; tools: ToolDefinition[] }): Promise<ChatCompletion>;
}

export type AssistantErrorCode =
  | 'ASSISTANT_NOT_CONFIGURED'
  | 'ASSISTANT_MISCONFIGURED'
  | 'ASSISTANT_RATE_LIMITED'
  | 'ASSISTANT_QUOTA_EXCEEDED'
  | 'ASSISTANT_TIMEOUT'
  | 'ASSISTANT_UNAVAILABLE';

const STATUS_BY_CODE: Record<AssistantErrorCode, number> = {
  ASSISTANT_NOT_CONFIGURED: 503,
  ASSISTANT_MISCONFIGURED: 503,
  ASSISTANT_RATE_LIMITED: 429,
  ASSISTANT_QUOTA_EXCEEDED: 503,
  ASSISTANT_TIMEOUT: 504,
  ASSISTANT_UNAVAILABLE: 502,
};

export class AssistantError extends AppError {
  constructor(code: AssistantErrorCode, message: string) {
    super(STATUS_BY_CODE[code], code, message);
    this.name = 'AssistantError';
  }
}
