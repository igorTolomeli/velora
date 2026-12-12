import { ApiError } from '../../shared/api/http-client';

const TOO_MANY_REQUESTS = 429;

const MESSAGES_BY_CODE: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'E-mail ou senha incorretos.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Já existe uma conta com este e-mail. Tente entrar.',
  USER_ALREADY_EXISTS: 'Já existe uma conta com este e-mail. Tente entrar.',
  INVALID_EMAIL: 'Informe um e-mail válido.',
  INVALID_NAME: 'Informe um nome válido.',
  PASSWORD_TOO_SHORT: 'A senha é curta demais.',
  PASSWORD_TOO_LONG: 'A senha é longa demais.',
  INVALID_TOKEN: 'Este link de redefinição é inválido ou expirou. Solicite um novo.',
  INVALID_ORIGIN: 'Não foi possível validar a origem da solicitação. Recarregue a página.',
  ALREADY_ONBOARDED: 'Seu negócio já está configurado.',
  VALIDATION_ERROR: 'Revise os campos destacados.',
  INSUFFICIENT_ROLE: 'Seu perfil não tem permissão para esta ação.',
  NOT_FOUND: 'Registro não encontrado. Ele pode ter sido removido.',
  CUSTOMER_PHONE_TAKEN: 'Já existe um cliente com este telefone.',
  SERVICE_IN_USE: 'Este serviço tem agendamentos. Desative-o em vez de excluir.',
  LOCATION_IN_USE: 'Este local tem agendamentos. Desative-o em vez de excluir.',
  SLOT_UNAVAILABLE: 'Este horário acabou de ficar indisponível. Escolha outro.',
  OUTSIDE_BUSINESS_HOURS: 'O horário precisa caber dentro do horário de atendimento.',
  SERIES_UNAVAILABLE: 'Nenhuma das datas escolhidas está mais livre. Recalcule as datas.',
  APPOINTMENT_IN_PAST: 'Escolha um horário no futuro.',
  APPOINTMENT_LOCKED: 'Agendamentos cancelados ou concluídos não podem ser alterados.',
  INVALID_STATUS_TRANSITION: 'Esta mudança de status não é permitida.',
  ASSISTANT_NOT_CONFIGURED:
    'O assistente de IA não está configurado. Defina OPENAI_API_KEY no servidor.',
  ASSISTANT_MISCONFIGURED:
    'O provedor de IA recusou a requisição. Verifique a chave e o modelo configurados.',
  ASSISTANT_RATE_LIMITED: 'O provedor de IA está limitando requisições. Aguarde e tente de novo.',
  ASSISTANT_QUOTA_EXCEEDED: 'A cota do provedor de IA acabou. Verifique o plano da conta OpenAI.',
  ASSISTANT_TIMEOUT: 'O assistente demorou demais para responder. Tente novamente.',
  ASSISTANT_UNAVAILABLE: 'O assistente está indisponível no momento. Tente novamente.',
  CONVERSATION_BUSY: 'Aguarde a resposta anterior do assistente.',
  CONVERSATION_CLOSED: 'Esta conversa está encerrada.',
};

/** User-facing message for a failed request. Never echoes raw server messages. */
export function describeError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
  }
  const byCode = error.code ? MESSAGES_BY_CODE[error.code] : undefined;
  if (byCode) {
    return byCode;
  }
  if (error.status === TOO_MANY_REQUESTS) {
    return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.';
  }
  return fallback;
}

/**
 * Field messages from a validation error, keyed by top-level field. The API writes these
 * messages in Portuguese for display next to the field.
 */
export function fieldErrorsOf(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.code !== 'VALIDATION_ERROR') {
    return {};
  }
  const result: Record<string, string> = {};
  for (const detail of error.details) {
    const field = detail.field.split('.')[0] ?? detail.field;
    result[field] ??= detail.message;
  }
  return result;
}
