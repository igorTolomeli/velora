import type { PrismaClient } from '../../generated/prisma/client.js';
import type {
  MembershipRole,
  OrganizationType as OrganizationTypeDb,
} from '../../generated/prisma/enums.js';
import { isUniqueViolation } from '../../shared/database/prisma-errors.js';
import { ConflictError, NotFoundError } from '../../shared/errors/app-error.js';
import { slugify, withRandomSuffix } from './organization-slug.js';
import { toRole } from './organization.permissions.js';
import {
  fromOrganizationTypeDb,
  toOrganizationTypeDb,
  type MemberOrganization,
  type OrganizationType,
} from './organization.types.js';

const MAX_SLUG_ATTEMPTS = 3;

interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  type: OrganizationTypeDb | null;
  timezone: string;
}

interface MembershipRow {
  role: MembershipRole;
  organization: OrganizationRow;
}

const ORGANIZATION_SELECT = {
  id: true,
  name: true,
  slug: true,
  type: true,
  timezone: true,
} as const;

const MEMBERSHIP_SELECT = {
  role: true,
  organization: { select: ORGANIZATION_SELECT },
} as const;

function toMemberOrganization({ role, organization }: MembershipRow): MemberOrganization {
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    type: fromOrganizationTypeDb(organization.type),
    timezone: organization.timezone,
    role: toRole(role),
  };
}

export interface SessionRef {
  userId: string;
  sessionId: string;
}

export interface CreateOrganizationInput {
  name: string;
  type: OrganizationType | null;
}

export interface UpdateOrganizationInput {
  name?: string;
  type?: OrganizationType | null;
}

export function createOrganizationService(prisma: PrismaClient) {
  async function listForUser(userId: string): Promise<MemberOrganization[]> {
    const memberships = await prisma.organizationMembership.findMany({
      where: { userId },
      select: MEMBERSHIP_SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return memberships.map(toMemberOrganization);
  }

  /** Returns the organization only if the user is a member; otherwise `null`. */
  async function findForMember(
    userId: string,
    organizationId: string,
  ): Promise<MemberOrganization | null> {
    const membership = await prisma.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      select: MEMBERSHIP_SELECT,
    });
    return membership ? toMemberOrganization(membership) : null;
  }

  async function storeActiveOrganization(
    { userId, sessionId }: SessionRef,
    organizationId: string | null,
  ): Promise<void> {
    await prisma.session.updateMany({
      where: { id: sessionId, userId },
      data: { activeOrganizationId: organizationId },
    });
  }

  /**
   * The session only stores a preference. Membership is checked on every call, so a removed
   * membership or a stale value can never grant access; the user's oldest membership is the
   * fallback.
   */
  async function resolveActive(
    ref: SessionRef,
    preferredOrganizationId: string | null,
  ): Promise<MemberOrganization | null> {
    if (preferredOrganizationId) {
      const preferred = await findForMember(ref.userId, preferredOrganizationId);
      if (preferred) {
        return preferred;
      }
    }

    const [fallback] = await listForUser(ref.userId);
    const fallbackId = fallback?.id ?? null;
    if (fallbackId !== preferredOrganizationId) {
      await storeActiveOrganization(ref, fallbackId);
    }
    return fallback ?? null;
  }

  async function setActive(ref: SessionRef, organizationId: string): Promise<MemberOrganization> {
    const organization = await findForMember(ref.userId, organizationId);
    if (!organization) {
      throw new NotFoundError('Organization not found.');
    }
    await storeActiveOrganization(ref, organization.id);
    return organization;
  }

  /**
   * Onboarding: creates the user's first organization, the owner membership and selects it in the
   * session, atomically. The user row is locked so concurrent submissions cannot create two.
   */
  async function createInitial(
    ref: SessionRef,
    input: CreateOrganizationInput,
  ): Promise<MemberOrganization> {
    const baseSlug = slugify(input.name);

    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      try {
        return await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM users WHERE id = ${ref.userId}::uuid FOR UPDATE`;

          const existingMemberships = await tx.organizationMembership.count({
            where: { userId: ref.userId },
          });
          if (existingMemberships > 0) {
            throw new ConflictError(
              'ALREADY_ONBOARDED',
              'This user already belongs to an organization.',
            );
          }

          const slugTaken =
            attempt > 0 || (await tx.organization.count({ where: { slug: baseSlug } })) > 0;
          const membership = await tx.organizationMembership.create({
            data: {
              role: 'OWNER',
              user: { connect: { id: ref.userId } },
              organization: {
                create: {
                  name: input.name,
                  slug: slugTaken ? withRandomSuffix(baseSlug) : baseSlug,
                  type: input.type ? toOrganizationTypeDb(input.type) : null,
                },
              },
            },
            select: MEMBERSHIP_SELECT,
          });

          await tx.session.updateMany({
            where: { id: ref.sessionId, userId: ref.userId },
            data: { activeOrganizationId: membership.organization.id },
          });

          return toMemberOrganization(membership);
        });
      } catch (error) {
        if (!isUniqueViolation(error) || attempt === MAX_SLUG_ATTEMPTS - 1) {
          throw error;
        }
      }
    }
    throw new Error('Unreachable: slug attempts exhausted without result.');
  }

  async function update(
    member: MemberOrganization,
    input: UpdateOrganizationInput,
  ): Promise<MemberOrganization> {
    const organization = await prisma.organization.update({
      where: { id: member.id },
      data: {
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.type === undefined
          ? {}
          : { type: input.type === null ? null : toOrganizationTypeDb(input.type) }),
      },
      select: ORGANIZATION_SELECT,
    });
    return { ...member, ...organization, type: fromOrganizationTypeDb(organization.type) };
  }

  return { listForUser, findForMember, resolveActive, setActive, createInitial, update };
}

export type OrganizationService = ReturnType<typeof createOrganizationService>;
