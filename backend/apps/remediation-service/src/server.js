import { app } from './app.js';
import { runMigrations, pool } from './db/index.js';
import { createBrokerClient, Topology } from '@aegis/messaging';
import { remediationService } from './services/remediationService.js';
import { RemediationWorker } from './workers/remediationWorker.js';
import { createLogger } from '@aegis/logger';
import { config } from './config.js';

const logger = createLogger('remediation-service:main');
const PORT = config.port;

let server = null;
let brokerClient = null;
let remediationWorker = null;

async function start() {
  try {
    try {
      await runMigrations();
    } catch (err) {
      logger.warn('Could not run database migrations on startup; running in fallback mode', { error: err.message });
    }

    brokerClient = await createBrokerClient({
      url: config.rabbitmqUrl,
      inMemoryFallback: true
    });
    app.locals.brokerClient = brokerClient;
    remediationService.setBrokerClient(brokerClient);

    // Initialize and start background remediation worker
    remediationWorker = new RemediationWorker(brokerClient, remediationService);
    await remediationWorker.start();
    app.locals.remediationWorker = remediationWorker;

    server = app.listen(PORT, () => {
      logger.info(`AEGIS Remediation Service started on port ${PORT}`, {
        port: PORT,
        nodeEnv: config.nodeEnv,
        pid: process.pid
      });
    });
  } catch (err) {
    logger.error('Failed to start Remediation Service', { error: err.message });
    process.exit(1);
  }
}

// Graceful Shutdown (Rule 9: 30-second termination window)
async function shutdown(signal) {
  logger.info(`Received ${signal}. Initiating graceful shutdown...`);
  const shutdownTimeout = setTimeout(() => {
    logger.error('Graceful shutdown timed out (30s). Forcing termination.');
    process.exit(1);
  }, 30000);

  if (server) {
    server.close(async () => {
      logger.info('HTTP server closed.');
      try {
        if (remediationWorker) await remediationWorker.stop();
        if (brokerClient) await brokerClient.close();
        await pool.end();
        logger.info('Database pool and message broker connections closed.');
      } catch (err) {
        logger.error('Error during resource cleanup', { error: err.message });
      } finally {
        clearTimeout(shutdownTimeout);
        process.exit(0);
      }
    });
  } else {
    clearTimeout(shutdownTimeout);
    process.exit(0);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

if (process.env.NODE_ENV !== 'test') {
  start();
}
