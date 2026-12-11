import type { ErrorRequestHandler } from 'express';
import { AppError, type ErrorDetail } from '../shared/errors/app-error.js';
import { describeError, logger } from '../shared/logger.js';

export interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: ErrorDetail[];
  };
}

interface ExposableHttpError {
  status: number;
  message: string;
  expose: true;
}

function isExposableClientError(error: unknown): error is ExposableHttpError {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const { status, expose } = error as Partial<ExposableHttpError>;
  return typeof status === 'number' && status >= 400 && status < 500 && expose === true;
}

function errorBody(code: string, message: string, details?: ErrorDetail[]): ErrorResponseBody {
  return { error: details ? { code, message, details } : { code, message } };
}

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    res.status(error.statusCode).json(errorBody(error.code, error.message, error.details));
    return;
  }

  if (isExposableClientError(error)) {
    res.status(error.status).json(errorBody('INVALID_REQUEST', error.message));
    return;
  }

  logger.error('Unhandled error', {
    method: req.method,
    path: req.originalUrl,
    error: describeError(error),
  });
  res.status(500).json(errorBody('INTERNAL_SERVER_ERROR', 'An unexpected error occurred.'));
};
