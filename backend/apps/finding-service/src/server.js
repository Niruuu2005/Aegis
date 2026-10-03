import { app } from './app.js';
import { runMigrations, close as closeDb } from './db/index.js';
import { createBrokerClient, Topology } from '@aegis/messaging';
import { ingestScanResult } from './services/findingService.js';
import { captureSnapshot } from './services/driftService.js';
import { createLogger } from '@aegis/logger';

const logger = createLogger('finding-service:main');
const PORT = parseInt(process.env.PORT || '3006', 10);

async function start() {
  try {
    await runMigrations();

    const brokerClient = await createBrokerClient({
      url: process.env.RABBITMQ_URL,
      inMemoryFallback: true
    });
    app.locals.brokerClient = brokerClient;

    // Subscribe to scan results emitted by collector
    if (brokerClient.channel) {
      await brokerClient.channel.consume(Topology.QUEUE_SCAN_RESULTS, async (msg) => {
        if (!msg) return;
        try {
          const resultEnvelope = JSON.parse(msg.content.toString());
          logger.info('Received scan result envelope for evaluation', {
            assessmentId: resultEnvelope.assessmentId,
            assetId: resultEnvelope.assetId,
            controlId: resultEnvelope.control?.id
          });

          const assetId = resultEnvelope.assetId || resultEnvelope.evidence?.targetId;
          const control = resultEnvelope.control || (resultEnvelope.evidence?.controlId ? {
            id: resultEnvelope.evidence.controlId,
            controlCode: resultEnvelope.evidence.controlId,
            title: `Control ${resultEnvelope.evidence.controlId}`,
            severity: 'HIGH'
          } : null);
          const evidence = resultEnvelope.evidence;

          // Ingest finding if control & evidence are provided
          if (assetId && control && evidence) {
            await ingestScanResult({
              assetId,
              assessmentId: resultEnvelope.assessmentId || resultEnvelope.jobId,
              policyVersionId: resultEnvelope.policyVersionId,
              control,
              evidence,
              assetCriticality: resultEnvelope.assetCriticality || 'tier_2',
              exposureLevel: resultEnvelope.exposureLevel || 'internal_prod'
            });

            // Capture configuration snapshot for drift detection
            const rawState = evidence.parsedState || evidence.output;
            if (rawState) {
              await captureSnapshot({
                assetId,
                assessmentId: resultEnvelope.assessmentId || resultEnvelope.jobId,
                rawState: typeof rawState === 'object' ? rawState : { output: rawState },
                isGolden: false
              });
            }
          }

          brokerClient.channel.ack(msg);
        } catch (err) {
          logger.error('Failed to process scan result envelope', { error: err.message });
          brokerClient.channel.nack(msg, false, false);
        }
      });
      logger.info('Finding service subscribed to scan results queue');
    }

    const server = app.listen(PORT, '0.0.0.0', () => {
      logger.info(`Finding Service listening on port ${PORT}`, { port: PORT });
    });

    const shutdown = async (signal) => {
      logger.info(`Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        logger.info('HTTP server closed.');
        try {
          await brokerClient.close();
          await closeDb();
          process.exit(0);
        } catch (err) {
          logger.error('Error closing Finding Service during shutdown', { error: err.message });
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
    logger.error('Failed to start Finding Service', { error: err.message, stack: err.stack });
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  start();
}
