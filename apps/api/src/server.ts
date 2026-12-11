import { createApp } from './app.js';
import { config } from './config/index.js';
import { checkDatabaseConnection, prisma } from './shared/database/prisma.js';
import { describeError, logger } from './shared/logger.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const app = createApp({ checkDatabase: checkDatabaseConnection });

const server = app.listen(config.port, () => {
  logger.info(`API listening on port ${config.port}`, { nodeEnv: config.nodeEnv });
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info(`Received ${signal}, shutting down`);

  setTimeout(() => {
    logger.error('Graceful shutdown timed out, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  server.close((closeError) => {
    prisma
      .$disconnect()
      .catch((error: unknown) =>
        logger.error('Failed to disconnect Prisma', { error: describeError(error) }),
      )
      .finally(() => process.exit(closeError ? 1 : 0));
  });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
