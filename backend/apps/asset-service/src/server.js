import { app } from './app.js';
import { runMigrations, close } from './db/index.js';
import { createLogger } from '@aegis/logger';

const logger = createLogger('asset-service:main');
const PORT = parseInt(process.env.PORT || '3001', 10);

async function start() {
  try {
    // Run automated schema migrations
    await runMigrations();

    const server = app.listen(PORT, '0.0.0.0', () => {
      logger.info(`Asset Service listening on port ${PORT}`, { port: PORT });
    });

    const shutdown = async (signal) => {
      logger.info(`Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        logger.info('HTTP server closed.');
        try {
          await close();
          process.exit(0);
        } catch (err) {
          logger.error('Error closing database pool during shutdown', { error: err.message });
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
    logger.error('Failed to start Asset Service', { error: err.message, stack: err.stack });
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  start();
}
