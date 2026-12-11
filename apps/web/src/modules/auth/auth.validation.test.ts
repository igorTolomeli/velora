import { describe, expect, it } from 'vitest';
import {
  normalizeEmail,
  normalizeName,
  validateEmail,
  validateName,
  validateNewPassword,
  validatePasswordConfirmation,
} from './auth.validation';

describe('auth validation', () => {
  it('normalizes email and name input', () => {
    expect(normalizeEmail('  Maria.Souza@Example.COM ')).toBe('maria.souza@example.com');
    expect(normalizeName('  Maria   da  Silva ')).toBe('Maria da Silva');
  });

  it('validates email addresses', () => {
    expect(validateEmail('')).toBe('Informe seu e-mail.');
    expect(validateEmail('maria@')).toBe('Informe um e-mail válido.');
    expect(validateEmail(' Maria@Example.com ')).toBeUndefined();
  });

  it('enforces the password length limits', () => {
    expect(validateNewPassword('')).toBe('Crie uma senha.');
    expect(validateNewPassword('1234567')).toMatch(/pelo menos 8/);
    expect(validateNewPassword('a'.repeat(129))).toMatch(/no máximo 128/);
    expect(validateNewPassword('12345678')).toBeUndefined();
  });

  it('requires a matching confirmation', () => {
    expect(validatePasswordConfirmation('senha-segura', '')).toBe('Confirme sua senha.');
    expect(validatePasswordConfirmation('senha-segura', 'outra')).toBe('As senhas não coincidem.');
    expect(validatePasswordConfirmation('senha-segura', 'senha-segura')).toBeUndefined();
  });

  it('validates names after collapsing whitespace', () => {
    expect(validateName('   ', 'Informe o nome.')).toBe('Informe o nome.');
    expect(validateName(' a ', 'Informe o nome.')).toMatch(/pelo menos 2/);
    expect(validateName('a'.repeat(121), 'Informe o nome.')).toMatch(/no máximo 120/);
    expect(validateName('Clínica Bem-Estar', 'Informe o nome.')).toBeUndefined();
  });
});
