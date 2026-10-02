import { app } from './app.js';
import { runMigrations, close as closeDb, query } from './db/index.js';
import { cronScheduler } from './scheduler/cronScheduler.js';
import { createBrokerClient, Topology } from '@aegis/messaging';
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

    // 3. Subscribe to scan results to advance job lifecycle to COMPLETED
    if (brokerClient.channel) {
      await brokerClient.channel.consume(Topology.QUEUE_SCAN_RESULTS, async (msg) => {
        if (!msg) return;
        try {
          const envelope = JSON.parse(msg.content.toString());
          const jobId = envelope.jobId || envelope.assessmentId;
          if (jobId) {
            await query(`
              UPDATE scan_jobs
              SET status = 'COMPLETED', completed_at = NOW(), updated_at = NOW()
              WHERE id = $1 AND status != 'COMPLETED'
            `, [jobId]);
            logger.info('Marked scan job as COMPLETED upon evidence reception', { jobId });
          }
          brokerClient.channel.ack(msg);
        } catch (err) {
          logger.warn('Failed to update scan job on result reception', { error: err.message });
        }
      });
      logger.info('Assessment Service subscribed to scan results queue');
    }

    // 4. Start recurring cron schedule poller (Domain 4.14)
    cronScheduler.start(brokerClient, parseInt(process.env.CRON_POLL_INTERVAL_MS || '60000', 10));

    const server = app.listen(PORT, '0.0.0.0', () => {
      logger.info(`Assessment Service listening on port ${PORT}`, { port: PORT });
    });

    const shutdown = async (signal) => {
      logger.info(`Received ${signal}. Shutting down gracefully...`);
      cronScheduler.stop();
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
