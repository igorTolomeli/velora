import type { RequestHandler } from 'express';
import { logger } from '../shared/logger.js';

const TOKEN_IN_PATH = /(\/reset-password\/)[^/?]+/;

/**
 * Logs method, path and status only. Query strings are dropped and path-embedded tokens
 * (Better Auth's `/reset-password/:token` redirect) are masked, so tokens never reach the logs.
 */
export function redactRequestPath(originalUrl: string): string {
  const [path = ''] = originalUrl.split('?');
  return path.replace(TOKEN_IN_PATH, '$1[redacted]');
}

export const requestLogger: RequestHandler = (req, res, next) => {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logger.info(
      `${req.method} ${redactRequestPath(req.originalUrl)} ${res.statusCode} ${durationMs.toFixed(1)}ms`,
    );
  });

  next();
};
