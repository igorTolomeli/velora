import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { isRecordNotFound, isUniqueViolation } from '../../shared/database/prisma-errors.js';
import { ConflictError, NotFoundError } from '../../shared/errors/app-error.js';
import {
  toAppointmentSummary,
  APPOINTMENT_SUMMARY_SELECT,
  type AppointmentSummary,
} from '../scheduling/appointment.mapper.js';
import type {
  CreateCustomerInput,
  ListCustomersInput,
  UpdateCustomerInput,
} from './customer.schemas.js';

export interface CustomerDto {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerDetailDto extends CustomerDto {
  appointments: AppointmentSummary[];
}

const CUSTOMER_SELECT = {
  id: true,
  fullName: true,
  phone: true,
  email: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.CustomerSelect;

type CustomerRow = Prisma.CustomerGetPayload<{ select: typeof CUSTOMER_SELECT }>;

const HISTORY_LIMIT = 50;

function toCustomerDto(row: CustomerRow): CustomerDto {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function phoneTaken(): ConflictError {
  return new ConflictError('CUSTOMER_PHONE_TAKEN', 'Another customer already uses this phone.');
}

export function createCustomerService(prisma: PrismaClient) {
  async function list(organizationId: string, input: ListCustomersInput): Promise<CustomerDto[]> {
    const query = input.q ?? '';
    const digits = query.replace(/\D/g, '');
    const where: Prisma.CustomerWhereInput = { organizationId };
    if (query !== '') {
      where.OR = [
        { fullName: { contains: query, mode: 'insensitive' } },
        { email: { contains: query, mode: 'insensitive' } },
        ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
      ];
    }
    const rows = await prisma.customer.findMany({
      where,
      select: CUSTOMER_SELECT,
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take: input.limit,
    });
    return rows.map(toCustomerDto);
  }

  async function count(organizationId: string): Promise<number> {
    return prisma.customer.count({ where: { organizationId } });
  }

  async function get(organizationId: string, id: string): Promise<CustomerDetailDto> {
    const row = await prisma.customer.findUnique({
      where: { organizationId_id: { organizationId, id } },
      select: {
        ...CUSTOMER_SELECT,
        appointments: {
          select: APPOINTMENT_SUMMARY_SELECT,
          orderBy: { startsAt: 'desc' },
          take: HISTORY_LIMIT,
        },
      },
    });
    if (!row) {
      throw new NotFoundError('Customer not found.');
    }
    const { appointments, ...customer } = row;
    return { ...toCustomerDto(customer), appointments: appointments.map(toAppointmentSummary) };
  }

  async function create(organizationId: string, input: CreateCustomerInput): Promise<CustomerDto> {
    try {
      const row = await prisma.customer.create({
        data: { organizationId, ...input },
        select: CUSTOMER_SELECT,
      });
      return toCustomerDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw phoneTaken();
      }
      throw error;
    }
  }

  async function update(
    organizationId: string,
    id: string,
    input: UpdateCustomerInput,
  ): Promise<CustomerDto> {
    try {
      const row = await prisma.customer.update({
        where: { organizationId_id: { organizationId, id } },
        data: input,
        select: CUSTOMER_SELECT,
      });
      return toCustomerDto(row);
    } catch (error) {
      if (isRecordNotFound(error)) {
        throw new NotFoundError('Customer not found.');
      }
      if (isUniqueViolation(error)) {
        throw phoneTaken();
      }
      throw error;
    }
  }

  /**
   * Used by the assistant: the phone identifies the customer within the organization. An existing
   * record is never modified, so a chat cannot overwrite data the business already holds.
   */
  async function findOrCreateByPhone(
    organizationId: string,
    input: { fullName: string; phone: string; email: string | null },
  ): Promise<{ id: string; created: boolean }> {
    const existing = await prisma.customer.findUnique({
      where: { organizationId_phone: { organizationId, phone: input.phone } },
      select: { id: true },
    });
    if (existing) {
      return { id: existing.id, created: false };
    }
    try {
      const created = await prisma.customer.create({
        data: { organizationId, fullName: input.fullName, phone: input.phone, email: input.email },
        select: { id: true },
      });
      return { id: created.id, created: true };
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }
      const raced = await prisma.customer.findUniqueOrThrow({
        where: { organizationId_phone: { organizationId, phone: input.phone } },
        select: { id: true },
      });
      return { id: raced.id, created: false };
    }
  }

  return { list, count, get, create, update, findOrCreateByPhone };
}

export type CustomerService = ReturnType<typeof createCustomerService>;
