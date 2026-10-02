import { app } from './app.js';
import { runMigrations, close as closeDb } from './db/index.js';
import { createBrokerClient } from '@aegis/messaging';
import { createLogger } from '@aegis/logger';

const logger = createLogger('assessment-service:main');
const PORT = parseInt(process.env.PORT || '3003', 10);

async function start() {
  try {
    // 1. Run automated schema migrations
    await runMigrations();

    // 2. Initialize broker client
    const brokerClient = await createBrokerClient({
      url: process.env.RABBITMQ_URL,
      inMemoryFallback: true
    });
    app.locals.brokerClient = brokerClient;

    const server = app.listen(PORT, '0.0.0.0', () => {
      logger.info(`Assessment Service listening on port ${PORT}`, { port: PORT });
    });

    const shutdown = async (signal) => {
      logger.info(`Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        logger.info('HTTP server closed.');
        try {
          if (brokerClient) await brokerClient.close();
          await closeDb();
          process.exit(0);
        } catch (err) {
          logger.error('Error closing resources during shutdown', { error: err.message });
          process.exit(1);
        }
      });

      // Force terminate if graceful drainage exceeds 30s
      setTimeout(() => {
        logger.error('Forced shutdown due to 30s timeout expiration');
        process.exit(1);
      }, 30000).unref();
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    logger.error('Failed to start Assessment Service', { error: err.message, stack: err.stack });
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  start();
}
