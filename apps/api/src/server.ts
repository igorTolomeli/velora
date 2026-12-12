import { createApp } from './app.js';
import { config } from './config/index.js';
import { createOpenAiChatModel } from './modules/assistant/openai-chat-model.js';
import { createAuth } from './modules/auth/auth.js';
import { checkDatabaseConnection, prisma } from './shared/database/prisma.js';
import { describeError, logger } from './shared/logger.js';
import { createMailer } from './shared/mail/mailer.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const auth = createAuth({ prisma, config: config.auth, mailer: createMailer(config.mail) });
const { apiKey } = config.assistant;
const chatModel = apiKey ? createOpenAiChatModel({ ...config.assistant, apiKey }) : null;
const app = createApp({
  checkDatabase: checkDatabaseConnection,
  accounts: { auth, prisma, chatModel },
});

if (!config.mail.smtp) {
  logger.warn('SMTP_HOST is not set: password recovery emails cannot be delivered');
}
if (chatModel) {
  logger.info('AI assistant enabled', { model: chatModel.model });
} else {
  logger.warn('OPENAI_API_KEY is not set: the AI assistant is disabled');
}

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
