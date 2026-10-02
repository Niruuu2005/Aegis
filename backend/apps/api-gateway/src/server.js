import { app } from './app.js';
import { createLogger } from '@aegis/logger';

const logger = createLogger('api-gateway:main');
const PORT = parseInt(process.env.PORT || '8080', 10);

const server = app.listen(PORT, '0.0.0.0', () => {
  logger.info(`API Gateway listening on port ${PORT}`, { port: PORT });
});

const shutdown = (signal) => {
  logger.info(`Received ${signal}. Draining API Gateway connections...`);
  server.close(() => {
    logger.info('API Gateway closed gracefully.');
    process.exit(0);
  });

  setTimeout(() => {
    logger.error('Forced shutdown due to 30s timeout expiration');
    process.exit(1);
  }, 30000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
