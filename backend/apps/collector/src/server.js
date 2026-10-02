import { app } from './app.js';
import { createBrokerClient, Topology } from '@aegis/messaging';
import { CollectorService } from './services/collectorService.js';
import { createLogger } from '@aegis/logger';

const logger = createLogger('collector:main');
const PORT = parseInt(process.env.PORT || '3005', 10);

async function start() {
  try {
    const brokerClient = await createBrokerClient({
      url: process.env.RABBITMQ_URL,
      inMemoryFallback: true
    });

    const collectorService = new CollectorService(brokerClient);
    app.locals.brokerClient = brokerClient;
    app.locals.collectorService = collectorService;

    // Start consuming dispatched collector jobs from orchestrator mesh
    if (brokerClient.channel) {
      const queueToConsume = process.env.COLLECTOR_QUEUE || Topology.QUEUE_COLLECTOR_JOBS;
      await brokerClient.channel.consume(queueToConsume, async (msg) => {
        if (!msg) return;
        try {
          const job = JSON.parse(msg.content.toString());
          await collectorService.handleScanJob(job);
          brokerClient.channel.ack(msg);
        } catch (err) {
          logger.error('Collector failed to execute job', { error: err.message });
          brokerClient.channel.nack(msg, false, false); // send to DLQ
        }
      });
      collectorService.isListening = true;
      logger.info(`Collector subscribed to queue: ${queueToConsume}`);
    }

    const server = app.listen(PORT, '0.0.0.0', () => {
      logger.info(`Collector listening on port ${PORT}`, { port: PORT });
    });

    const shutdown = async (signal) => {
      logger.info(`Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        logger.info('HTTP server closed.');
        try {
          await brokerClient.close();
          process.exit(0);
        } catch (err) {
          logger.error('Error closing collector during shutdown', { error: err.message });
          process.exit(1);
        }
      });

      setTimeout(() => {
        logger.error('Forced shutdown due to 30s timeout expiration');
        process.exit(1);
      }, 30000).unref();
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    logger.error('Failed to start Collector', { error: err.message, stack: err.stack });
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  start();
}
