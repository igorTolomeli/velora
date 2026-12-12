export type Role = 'owner' | 'admin' | 'member';

export type OrganizationType =
  'health_wellness' | 'beauty_aesthetics' | 'fitness_sports' | 'other_services';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

/** An organization as seen by one of its members (`role` is the signed-in user's role). */
export interface MemberOrganization {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType | null;
  /** IANA time zone of the business; agenda times are shown in it. */
  timezone: string;
  role: Role;
}

export function canManageBusiness(role: Role): boolean {
  return role === 'owner' || role === 'admin';
}

export interface MeResponse {
  user: SessionUser;
  organizations: MemberOrganization[];
  activeOrganization: MemberOrganization | null;
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Proprietário(a)',
  admin: 'Administrador(a)',
  member: 'Membro',
};

export const ORGANIZATION_TYPE_OPTIONS: readonly { value: OrganizationType; label: string }[] = [
  { value: 'health_wellness', label: 'Saúde e bem-estar' },
  { value: 'beauty_aesthetics', label: 'Beleza e estética' },
  { value: 'fitness_sports', label: 'Fitness e esportes' },
  { value: 'other_services', label: 'Outros serviços' },
];
