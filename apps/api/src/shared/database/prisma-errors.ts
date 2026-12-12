import { Prisma } from '../../generated/prisma/client.js';

interface DriverAdapterCause {
  originalCode?: unknown;
  originalMessage?: unknown;
}

function driverCause(error: Prisma.PrismaClientKnownRequestError): DriverAdapterCause | null {
  const adapterError = (error.meta as { driverAdapterError?: { cause?: unknown } } | undefined)
    ?.driverAdapterError;
  const cause = adapterError?.cause;
  return cause !== null && typeof cause === 'object' ? (cause as DriverAdapterCause) : null;
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

export function isForeignKeyViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
}

export function isRecordNotFound(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025';
}

/** PostgreSQL `exclusion_violation` (23P01) raised by the named constraint. */
export function isExclusionViolation(error: unknown, constraint: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }
  const cause = driverCause(error);
  if (cause?.originalCode !== '23P01') {
    return false;
  }
  const message = typeof cause.originalMessage === 'string' ? cause.originalMessage : '';
  return message.includes(constraint);
}
