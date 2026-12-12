import type { MembershipRole } from '../../generated/prisma/enums.js';

export const ROLES = ['owner', 'admin', 'member'] as const;
export type Role = (typeof ROLES)[number];

const ROLE_BY_DB_VALUE: Record<MembershipRole, Role> = {
  OWNER: 'owner',
  ADMIN: 'admin',
  MEMBER: 'member',
};

export function toRole(value: MembershipRole): Role {
  return ROLE_BY_DB_VALUE[value];
}

/** Only the permissions the current product scope needs; extend as modules are added. */
export type Permission =
  | 'organization:read'
  | 'organization:update'
  /** Create and edit services and locations. */
  | 'catalog:manage'
  /** Change the weekly business hours. */
  | 'schedule:manage';

const MANAGER_PERMISSIONS: ReadonlySet<Permission> = new Set([
  'organization:read',
  'organization:update',
  'catalog:manage',
  'schedule:manage',
]);

const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  owner: MANAGER_PERMISSIONS,
  admin: MANAGER_PERMISSIONS,
  member: new Set(['organization:read']),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}
