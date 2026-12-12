import type { Request } from 'express';
import { z } from 'zod';
import { NotFoundError } from '../errors/app-error.js';

const idSchema = z.uuid();

/** Reads a uuid route parameter. Malformed ids get the same 404 as unknown ones. */
export function idParam(req: Request, name = 'id', message = 'Resource not found.'): string {
  const parsed = idSchema.safeParse(req.params[name]);
  if (!parsed.success) {
    throw new NotFoundError(message);
  }
  return parsed.data;
}
