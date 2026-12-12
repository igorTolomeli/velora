import type { OrganizationType as OrganizationTypeDb } from '../../generated/prisma/enums.js';
import type { Role } from './organization.permissions.js';

export const ORGANIZATION_TYPES = [
  'health_wellness',
  'beauty_aesthetics',
  'fitness_sports',
  'other_services',
] as const;
export type OrganizationType = (typeof ORGANIZATION_TYPES)[number];

const TYPE_TO_DB: Record<OrganizationType, OrganizationTypeDb> = {
  health_wellness: 'HEALTH_WELLNESS',
  beauty_aesthetics: 'BEAUTY_AESTHETICS',
  fitness_sports: 'FITNESS_SPORTS',
  other_services: 'OTHER_SERVICES',
};

const TYPE_FROM_DB: Record<OrganizationTypeDb, OrganizationType> = {
  HEALTH_WELLNESS: 'health_wellness',
  BEAUTY_AESTHETICS: 'beauty_aesthetics',
  FITNESS_SPORTS: 'fitness_sports',
  OTHER_SERVICES: 'other_services',
};

export function toOrganizationTypeDb(type: OrganizationType): OrganizationTypeDb {
  return TYPE_TO_DB[type];
}

export function fromOrganizationTypeDb(type: OrganizationTypeDb | null): OrganizationType | null {
  return type === null ? null : TYPE_FROM_DB[type];
}

/** An organization as seen by one of its members. */
export interface MemberOrganization {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType | null;
  /** IANA time zone of the business (business hours, agenda, assistant). */
  timezone: string;
  role: Role;
}
