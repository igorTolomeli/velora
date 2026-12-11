import { describe, expect, it } from 'vitest';
import { slugify, withRandomSuffix } from './organization-slug.js';
import { hasPermission, toRole } from './organization.permissions.js';

describe('slugify', () => {
  it('produces URL-safe slugs from Portuguese names', () => {
    expect(slugify('  Clínica Bem-Estar & Saúde ')).toBe('clinica-bem-estar-saude');
    expect(slugify('Estúdio Ação 24h')).toBe('estudio-acao-24h');
  });

  it('falls back when nothing usable remains and caps the length', () => {
    expect(slugify('!!!')).toBe('organizacao');
    expect(slugify('a'.repeat(100)).length).toBeLessThanOrEqual(48);
  });

  it('adds a random suffix for collisions', () => {
    expect(withRandomSuffix('clinica')).toMatch(/^clinica-[0-9a-f]{6}$/);
  });
});

describe('permissions', () => {
  it('maps database roles to API roles', () => {
    expect(toRole('OWNER')).toBe('owner');
    expect(toRole('ADMIN')).toBe('admin');
    expect(toRole('MEMBER')).toBe('member');
  });

  it('lets every role read but only owners and admins update', () => {
    expect(hasPermission('member', 'organization:read')).toBe(true);
    expect(hasPermission('member', 'organization:update')).toBe(false);
    expect(hasPermission('admin', 'organization:update')).toBe(true);
    expect(hasPermission('owner', 'organization:update')).toBe(true);
  });
});
