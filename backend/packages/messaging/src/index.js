import amqp from 'amqplib';
import { EventEmitter } from 'node:events';
import { createLogger } from '@aegis/logger';

const logger = createLogger('messaging:broker');

export const Topology = Object.freeze({
  EXCHANGE: 'scm.topic',
  QUEUE_SCAN_JOBS: 'scm.scan.jobs',
  QUEUE_ORCHESTRATOR_JOBS: 'scm.scan.jobs',
  QUEUE_COLLECTOR_JOBS: 'scm.collector.jobs',
  QUEUE_SCAN_RESULTS: 'scm.scan.results',
  QUEUE_SCAN_DLQ: 'scm.scan.jobs.dlq',
  ROUTING_KEY_SCAN_JOB: 'scm.scan.job.dispatch',
  ROUTING_KEY_COLLECTOR_JOB: 'scm.collector.job.dispatch',
  ROUTING_KEY_SCAN_RESULT: 'scm.scan.result.submit',

  // Closed-loop remediation topology
  QUEUE_REMEDIATION_JOBS: 'scm.remediation.jobs',
  QUEUE_REMEDIATION_RESULTS: 'scm.remediation.results',
  QUEUE_REMEDIATION_DLQ: 'scm.remediation.jobs.dlq',
  ROUTING_KEY_REMEDIATION_JOB: 'scm.remediation.job.dispatch',
  ROUTING_KEY_REMEDIATION_RESULT: 'scm.remediation.result.submit'
});

/**
 * In-memory fallback channel for deterministic tests and offline execution
 */
class InMemoryChannel extends EventEmitter {
  constructor() {
    super();
    this.queues = new Map();
    this.consumers = new Map();
  }

  async assertExchange(exchange, type, options = {}) {
    return { exchange };
  }

  async assertQueue(queue, options = {}) {
    if (!this.queues.has(queue)) {
      this.queues.set(queue, []);
    }
    return { queue, messageCount: this.queues.get(queue).length, consumerCount: 0 };
  }

  async bindQueue(queue, exchange, pattern) {
    return {};
  }

  async sendToQueue(queue, content, options = {}) {
    const msg = {
      content: Buffer.isBuffer(content) ? content : Buffer.from(content),
      fields: { routingKey: queue, deliveryTag: Date.now() },
      properties: { ...options }
    };

    if (this.consumers.has(queue) && this.consumers.get(queue).length > 0) {
      const consumer = this.consumers.get(queue)[0];
      setImmediate(() => consumer(msg));
    } else {
      if (!this.queues.has(queue)) this.queues.set(queue, []);
      this.queues.get(queue).push(msg);
    }
    return true;
  }

  async publish(exchange, routingKey, content, options = {}) {
    return this.sendToQueue(routingKey, content, options);
  }

  async consume(queue, onMessage, options = {}) {
    if (!this.consumers.has(queue)) {
      this.consumers.set(queue, []);
    }
    this.consumers.get(queue).push(onMessage);

    // Drain queued items
    if (this.queues.has(queue)) {
      const items = [...this.queues.get(queue)];
      this.queues.set(queue, []);
      for (const item of items) {
        setImmediate(() => onMessage(item));
      }
    }
    return { consumerTag: `consumer-${Date.now()}` };
  }

  ack(message) {}
  nack(message, allUpTo = false, requeue = true) {
    if (requeue && message.fields?.routingKey) {
      this.sendToQueue(message.fields.routingKey, message.content, message.properties);
    }
  }

  async close() {
    this.removeAllListeners();
  }
}

export async function setupTopology(channel) {
  // Exchange
  await channel.assertExchange(Topology.EXCHANGE, 'topic', { durable: true });

  // Dead Letter Queue
  await channel.assertQueue(Topology.QUEUE_SCAN_DLQ, { durable: true });
  await channel.assertQueue(Topology.QUEUE_REMEDIATION_DLQ, { durable: true });

  // Main Scan Jobs Queue (consumed by job-orchestrator)
  await channel.assertQueue(Topology.QUEUE_SCAN_JOBS, {
    durable: true,
    deadLetterExchange: '',
    deadLetterRoutingKey: Topology.QUEUE_SCAN_DLQ
  });
  await channel.bindQueue(Topology.QUEUE_SCAN_JOBS, Topology.EXCHANGE, 'scm.scan.job.#');

  // Main Collector Jobs Queue (routed by job-orchestrator, consumed by collector)
  await channel.assertQueue(Topology.QUEUE_COLLECTOR_JOBS, {
    durable: true,
    deadLetterExchange: '',
    deadLetterRoutingKey: Topology.QUEUE_SCAN_DLQ
  });
  await channel.bindQueue(Topology.QUEUE_COLLECTOR_JOBS, Topology.EXCHANGE, 'scm.collector.job.#');

  // Main Scan Results Queue
  await channel.assertQueue(Topology.QUEUE_SCAN_RESULTS, { durable: true });
  await channel.bindQueue(Topology.QUEUE_SCAN_RESULTS, Topology.EXCHANGE, 'scm.scan.result.#');

  // Remediation Jobs Queue with DLQ routing
  await channel.assertQueue(Topology.QUEUE_REMEDIATION_JOBS, {
    durable: true,
    deadLetterExchange: '',
    deadLetterRoutingKey: Topology.QUEUE_REMEDIATION_DLQ
  });
  await channel.bindQueue(Topology.QUEUE_REMEDIATION_JOBS, Topology.EXCHANGE, 'scm.remediation.job.#');

  // Remediation Results Queue
  await channel.assertQueue(Topology.QUEUE_REMEDIATION_RESULTS, { durable: true });
  await channel.bindQueue(Topology.QUEUE_REMEDIATION_RESULTS, Topology.EXCHANGE, 'scm.remediation.result.#');

  logger.info('AMQP Exchange and Queue topology configured successfully.');
}

/**
 * Creates a robust BrokerClient that connects to RabbitMQ or falls back cleanly
 */
export async function createBrokerClient({ url, inMemoryFallback = true } = {}) {
  const amqpUrl = url || process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672';
  let connection = null;
  let channel = null;
  let isLive = false;

  try {
    connection = await amqp.connect(amqpUrl);
    channel = await connection.createChannel();
    await setupTopology(channel);
    isLive = true;
    logger.info('Connected to live RabbitMQ message broker', { url: amqpUrl });
  } catch (err) {
    if (inMemoryFallback) {
      logger.warn('Live RabbitMQ unavailable, initializing in-memory fallback broker channel for testing', {
        error: err.message
      });
      channel = new InMemoryChannel();
      await setupTopology(channel);
      isLive = false;
    } else {
      logger.error('Failed to connect to RabbitMQ broker and in-memory fallback is disabled', { error: err.message });
      throw err;
    }
  }

  return {
    isLive,
    channel,
    connection,
    async publishJob(jobPayload, { correlationId } = {}) {
      const buffer = Buffer.from(JSON.stringify(jobPayload));
      return channel.sendToQueue(Topology.QUEUE_SCAN_JOBS, buffer, {
        persistent: true,
        correlationId: correlationId || jobPayload.correlationId || `corr-${Date.now()}`,
        timestamp: Date.now()
      });
    },
    async publishCollectorJob(jobPayload, { correlationId } = {}) {
      const buffer = Buffer.from(JSON.stringify(jobPayload));
      return channel.sendToQueue(Topology.QUEUE_COLLECTOR_JOBS, buffer, {
        persistent: true,
        correlationId: correlationId || jobPayload.correlationId || `corr-${Date.now()}`,
        timestamp: Date.now()
      });
    },
    async publishResult(resultPayload, { correlationId } = {}) {
      const buffer = Buffer.from(JSON.stringify(resultPayload));
      return channel.sendToQueue(Topology.QUEUE_SCAN_RESULTS, buffer, {
        persistent: true,
        correlationId: correlationId || resultPayload.correlationId || `corr-${Date.now()}`,
        timestamp: Date.now()
      });
    },
    async publishRemediationJob(jobPayload, { correlationId } = {}) {
      const buffer = Buffer.from(JSON.stringify(jobPayload));
      return channel.sendToQueue(Topology.QUEUE_REMEDIATION_JOBS, buffer, {
        persistent: true,
        correlationId: correlationId || jobPayload.correlationId || `corr-${Date.now()}`,
        timestamp: Date.now()
      });
    },
    async publishRemediationResult(resultPayload, { correlationId } = {}) {
      const buffer = Buffer.from(JSON.stringify(resultPayload));
      return channel.sendToQueue(Topology.QUEUE_REMEDIATION_RESULTS, buffer, {
        persistent: true,
        correlationId: correlationId || resultPayload.correlationId || `corr-${Date.now()}`,
        timestamp: Date.now()
      });
    },
    async publishDlq(failedPayload, { reason, correlationId } = {}) {
      const envelope = {
        ...failedPayload,
        dlqReason: reason,
        deadLetteredAt: new Date().toISOString()
      };
      const buffer = Buffer.from(JSON.stringify(envelope));
      return channel.sendToQueue(Topology.QUEUE_SCAN_DLQ, buffer, {
        persistent: true,
        correlationId
      });
    },
    async close() {
      if (channel) await channel.close();
      if (connection) await connection.close();
      logger.info('Broker connection and channel closed gracefully.');
    }
  };
}
