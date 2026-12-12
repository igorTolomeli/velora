import { z } from 'zod';
import { LOCATION_TYPES } from './catalog.types.js';

export const SERVICE_MIN_DURATION = 5;
export const SERVICE_MAX_DURATION = 720;
export const MAX_PRICE_CENTS = 10_000_000;

const nameSchema = z
  .string()
  .trim()
  .min(2, 'Informe um nome com ao menos 2 caracteres.')
  .max(120, 'O nome deve ter no máximo 120 caracteres.');

function optionalText(max: number, label: string) {
  return z
    .string()
    .trim()
    .max(max, `${label} deve ter no máximo ${max} caracteres.`)
    .transform((value) => (value === '' ? null : value))
    .nullable();
}

const durationSchema = z
  .number()
  .int('A duração deve ser em minutos inteiros.')
  .min(SERVICE_MIN_DURATION, `A duração mínima é de ${SERVICE_MIN_DURATION} minutos.`)
  .max(SERVICE_MAX_DURATION, `A duração máxima é de ${SERVICE_MAX_DURATION / 60} horas.`)
  .refine((value) => value % 5 === 0, 'Use múltiplos de 5 minutos.');

const priceSchema = z
  .number()
  .int('Preço inválido.')
  .min(0, 'O preço não pode ser negativo.')
  .max(MAX_PRICE_CENTS, 'Preço acima do permitido.');

const locationIdsSchema = z
  .array(z.uuid('Local inválido.'))
  .max(20, 'Selecione no máximo 20 locais.')
  .transform((ids) => [...new Set(ids)]);

export const createServiceSchema = z.strictObject({
  name: nameSchema,
  description: optionalText(1000, 'A descrição').optional().default(null),
  durationMinutes: durationSchema,
  priceCents: priceSchema,
  active: z.boolean().optional().default(true),
  locationIds: locationIdsSchema.optional().default([]),
});

export const updateServiceSchema = z
  .strictObject({
    name: nameSchema.optional(),
    description: optionalText(1000, 'A descrição').optional(),
    durationMinutes: durationSchema.optional(),
    priceCents: priceSchema.optional(),
    active: z.boolean().optional(),
    locationIds: locationIdsSchema.optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const createLocationSchema = z.strictObject({
  name: nameSchema,
  address: optionalText(300, 'O endereço').optional().default(null),
  type: z.enum(LOCATION_TYPES, 'Tipo de local inválido.'),
  active: z.boolean().optional().default(true),
});

export const updateLocationSchema = z
  .strictObject({
    name: nameSchema.optional(),
    address: optionalText(300, 'O endereço').optional(),
    type: z.enum(LOCATION_TYPES, 'Tipo de local inválido.').optional(),
    active: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type CreateServiceInput = z.output<typeof createServiceSchema>;
export type UpdateServiceInput = z.output<typeof updateServiceSchema>;
export type CreateLocationInput = z.output<typeof createLocationSchema>;
export type UpdateLocationInput = z.output<typeof updateLocationSchema>;
