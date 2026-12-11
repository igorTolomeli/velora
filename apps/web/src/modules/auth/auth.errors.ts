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
};

/** User-facing message for a failed request. Never echoes raw server messages. */
export function describeError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
  }
  if (error.status === TOO_MANY_REQUESTS) {
    return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.';
  }
  return (error.code && MESSAGES_BY_CODE[error.code]) || fallback;
}
