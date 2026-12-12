import { z } from 'zod';
import { normalizePhone } from '../../shared/phone.js';

export const phoneSchema = z
  .string()
  .max(30, 'Telefone inválido.')
  .transform((value, context) => {
    const phone = normalizePhone(value);
    if (!phone) {
      context.addIssue({
        code: 'custom',
        message: 'Informe um telefone válido com DDD, por exemplo (11) 98765-4321.',
      });
      return z.NEVER;
    }
    return phone;
  });

const fullNameSchema = z
  .string()
  .trim()
  .min(2, 'Informe o nome completo.')
  .max(120, 'O nome deve ter no máximo 120 caracteres.');

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'E-mail inválido.')
  .pipe(z.email('E-mail inválido.'));

/** Empty strings clear optional text fields. */
function optionalText(max: number, label: string) {
  return z
    .string()
    .trim()
    .max(max, `${label} deve ter no máximo ${max} caracteres.`)
    .transform((value) => (value === '' ? null : value))
    .nullable();
}

const optionalEmailSchema = z.union([z.literal('').transform(() => null), emailSchema]).nullable();

export const createCustomerSchema = z.strictObject({
  fullName: fullNameSchema,
  phone: phoneSchema,
  email: optionalEmailSchema.optional().default(null),
  notes: optionalText(1000, 'As observações').optional().default(null),
});

export const updateCustomerSchema = z
  .strictObject({
    fullName: fullNameSchema.optional(),
    phone: phoneSchema.optional(),
    email: optionalEmailSchema.optional(),
    notes: optionalText(1000, 'As observações').optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const listCustomersSchema = z.object({
  q: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type CreateCustomerInput = z.output<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.output<typeof updateCustomerSchema>;
export type ListCustomersInput = z.output<typeof listCustomersSchema>;
