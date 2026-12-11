import { z } from 'zod';
import { ORGANIZATION_TYPES } from './organization.types.js';

export const ORGANIZATION_NAME_MIN_LENGTH = 2;
export const ORGANIZATION_NAME_MAX_LENGTH = 120;

const organizationNameSchema = z
  .string()
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(ORGANIZATION_NAME_MIN_LENGTH).max(ORGANIZATION_NAME_MAX_LENGTH));

const organizationTypeSchema = z.enum(ORGANIZATION_TYPES);

export const createOrganizationSchema = z.strictObject({
  name: organizationNameSchema,
  type: organizationTypeSchema.nullable().default(null),
});

export const updateOrganizationSchema = z
  .strictObject({
    name: organizationNameSchema.optional(),
    type: organizationTypeSchema.nullable().optional(),
  })
  .refine((input) => input.name !== undefined || input.type !== undefined, {
    message: 'Provide at least one field to update.',
  });

export const setActiveOrganizationSchema = z.strictObject({
  organizationId: z.uuid(),
});
