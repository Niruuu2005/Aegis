import { app } from './app.js';
import { runMigrations, close as closeDb } from './db/index.js';
import { createBrokerClient, Topology } from '@aegis/messaging';
import { recordEvent } from './services/auditLedgerService.js';
import { createLogger } from '@aegis/logger';

const logger = createLogger('audit-service:main');
const PORT = parseInt(process.env.PORT || '3007', 10);

async function start() {
  try {
    await runMigrations();

    const brokerClient = await createBrokerClient({
      url: process.env.RABBITMQ_URL,
      inMemoryFallback: true
    });
    app.locals.brokerClient = brokerClient;

    // Subscribe to audit events if messaging channel is active
    if (brokerClient.channel) {
      try {
        const q = await brokerClient.channel.assertQueue('scm.audit.events', { durable: true });
        await brokerClient.channel.bindQueue(q.queue, Topology.EXCHANGE_EVENTS, 'audit.#');

        await brokerClient.channel.consume(q.queue, async (msg) => {
          if (!msg) return;
          try {
            const eventPayload = JSON.parse(msg.content.toString());
            logger.info('Processing audit event from message broker', {
              eventType: eventPayload.eventType,
              actorId: eventPayload.actorId
            });

            await recordEvent({
              eventType: eventPayload.eventType || 'SYSTEM_EVENT',
              actorId: eventPayload.actorId || 'system',
              actorRole: eventPayload.actorRole || 'SYSTEM',
              correlationId: eventPayload.correlationId,
              payload: eventPayload.payload || {}
            });

            brokerClient.channel.ack(msg);
          } catch (err) {
            logger.error('Failed to append message broker event to audit ledger', { error: err.message });
            brokerClient.channel.nack(msg, false, false);
          }
        });
        logger.info('Audit service subscribed to scm.audit.events queue');
      } catch (subErr) {
        logger.warn('Failed to bind audit event queue, continuing in standalone mode', { error: subErr.message });
      }
    }

    const server = app.listen(PORT, '0.0.0.0', () => {
      logger.info(`Audit Service listening on port ${PORT}`, { port: PORT });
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
          logger.error('Error closing Audit Service during shutdown', { error: err.message });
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
    logger.error('Failed to start Audit Service', { error: err.message, stack: err.stack });
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  start();
}
