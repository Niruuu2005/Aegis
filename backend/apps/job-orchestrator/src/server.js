import { app } from './app.js';
import { createBrokerClient, Topology } from '@aegis/messaging';
import { OrchestratorService } from './services/orchestratorService.js';
import { createLogger } from '@aegis/logger';

const logger = createLogger('job-orchestrator:main');
const PORT = parseInt(process.env.PORT || '3004', 10);

async function start() {
  try {
    const brokerClient = await createBrokerClient({
      url: process.env.RABBITMQ_URL,
      inMemoryFallback: true
    });

    const orchestratorService = new OrchestratorService(brokerClient);
    await orchestratorService.start();

    // Subscribe to scan results to release leases and decrement zone concurrency
    if (brokerClient.channel) {
      await brokerClient.channel.consume(Topology.QUEUE_SCAN_RESULTS, async (msg) => {
        if (!msg) return;
        try {
          const resultEnvelope = JSON.parse(msg.content.toString());
          const jobId = resultEnvelope.jobId || resultEnvelope.evidence?.jobId;
          if (jobId) {
            orchestratorService.releaseLease(jobId);
          }
          brokerClient.channel.ack(msg);
        } catch (err) {
          logger.warn('Failed to process scan result in orchestrator', { error: err.message });
        }
      });
      logger.info('Orchestrator subscribed to scan results queue for lease lifecycle');
    }

    app.locals.brokerClient = brokerClient;
    app.locals.orchestratorService = orchestratorService;

    const server = app.listen(PORT, '0.0.0.0', () => {
      logger.info(`Job Orchestrator listening on port ${PORT}`, { port: PORT });
    });

    const shutdown = async (signal) => {
      logger.info(`Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        logger.info('HTTP server closed.');
        try {
          await orchestratorService.stop();
          await brokerClient.close();
          process.exit(0);
        } catch (err) {
          logger.error('Error closing orchestrator during shutdown', { error: err.message });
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
    logger.error('Failed to start Job Orchestrator', { error: err.message, stack: err.stack });
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  start();
}
