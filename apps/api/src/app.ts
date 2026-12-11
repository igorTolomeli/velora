import { toNodeHandler } from 'better-auth/node';
import express, { type Express } from 'express';
import { errorHandler } from './middlewares/error-handler.js';
import { normalizeForwardedProto } from './middlewares/forwarded-proto.js';
import { notFoundHandler } from './middlewares/not-found.js';
import { requestLogger } from './middlewares/request-logger.js';
import { AUTH_BASE_PATH } from './modules/auth/auth.constants.js';
import { createApiRouter, type ApiDependencies } from './routes/index.js';

export function createApp(dependencies: ApiDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(requestLogger);
  if (dependencies.accounts) {
    // Better Auth reads the raw request body, so it must be mounted before express.json().
    app.all(
      `${AUTH_BASE_PATH}/*splat`,
      normalizeForwardedProto,
      toNodeHandler(dependencies.accounts.auth),
    );
  }
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', createApiRouter(dependencies));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
