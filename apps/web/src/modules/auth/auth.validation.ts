/*
 * Client-side checks for instant feedback. They mirror the API limits; the API validates again
 * and remains the source of truth.
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 120;
const EMAIL_MAX_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type FieldErrors<TField extends string> = Partial<Record<TField, string>>;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function validateEmail(email: string): string | undefined {
  const value = normalizeEmail(email);
  if (!value) {
    return 'Informe seu e-mail.';
  }
  if (value.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(value)) {
    return 'Informe um e-mail válido.';
  }
  return undefined;
}

export function validateNewPassword(password: string): string | undefined {
  if (!password) {
    return 'Crie uma senha.';
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `A senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `A senha pode ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`;
  }
  return undefined;
}

export function validatePasswordConfirmation(
  password: string,
  confirmation: string,
): string | undefined {
  if (!confirmation) {
    return 'Confirme sua senha.';
  }
  return password === confirmation ? undefined : 'As senhas não coincidem.';
}

export function validateName(name: string, emptyMessage: string): string | undefined {
  const value = normalizeName(name);
  if (!value) {
    return emptyMessage;
  }
  if (value.length < NAME_MIN_LENGTH) {
    return `Use pelo menos ${NAME_MIN_LENGTH} caracteres.`;
  }
  if (value.length > NAME_MAX_LENGTH) {
    return `Use no máximo ${NAME_MAX_LENGTH} caracteres.`;
  }
  return undefined;
}

export function hasErrors<TField extends string>(errors: FieldErrors<TField>): boolean {
  return Object.values(errors).some(Boolean);
}
