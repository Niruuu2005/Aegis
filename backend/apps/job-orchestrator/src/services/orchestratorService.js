import { Topology } from '@aegis/messaging';
import { createLogger } from '@aegis/logger';

const logger = createLogger('job-orchestrator:service');

export class OrchestratorService {
  constructor(brokerClient, { maxRetries = 3 } = {}) {
    this.brokerClient = brokerClient;
    this.maxRetries = maxRetries;
    this.activeLeases = new Map(); // jobId -> leaseDetails
    this.retryTracker = new Map(); // jobId -> attemptCount
    this.consumerTag = null;
    this.isProcessing = false;
  }

  async start() {
    if (!this.brokerClient || !this.brokerClient.channel) {
      throw new Error('Broker client must be initialized before starting orchestrator');
    }

    const { channel } = this.brokerClient;
    this.isProcessing = true;

    const res = await channel.consume(Topology.QUEUE_SCAN_JOBS, async (msg) => {
      if (!msg) return;

      let payload = null;
      try {
        payload = JSON.parse(msg.content.toString());
      } catch (err) {
        logger.error('Failed to parse scan job message content, discarding to DLQ', { error: err.message });
        await this.brokerClient.publishDlq({ raw: msg.content.toString() }, { reason: 'Malformed JSON payload' });
        channel.ack(msg);
        return;
      }

      try {
        await this.handleJob(payload);
        channel.ack(msg);
      } catch (err) {
        logger.warn('Error handling scan job, evaluating retry policy', {
          jobId: payload.jobId,
          error: err.message
        });

        const attempts = (this.retryTracker.get(payload.jobId) || 0) + 1;
        this.retryTracker.set(payload.jobId, attempts);

        if (attempts <= this.maxRetries) {
          logger.info(`Re-queuing job ${payload.jobId} for retry attempt ${attempts}/${this.maxRetries}`);
          channel.nack(msg, false, true); // requeue
        } else {
          logger.error(`Job ${payload.jobId} exceeded max retries (${this.maxRetries}). Moving to Dead-Letter Queue (DLQ).`);
          await this.brokerClient.publishDlq(payload, {
            reason: `Exceeded max retries (${this.maxRetries}): ${err.message}`,
            correlationId: payload.correlationId
          });
          channel.ack(msg); // acknowledge to remove from primary queue
        }
      }
    });

    this.consumerTag = res?.consumerTag;
    logger.info('Scan job orchestrator consumer started listening on scm.scan.jobs queue');
  }

  async handleJob(payload) {
    const { jobId, assetId, policyId, correlationId } = payload;

    if (!jobId || !assetId || !policyId) {
      throw new Error('Invalid job payload: missing jobId, assetId, or policyId');
    }

    // Record lease
    const lease = {
      jobId,
      assetId,
      policyId,
      leasedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60000).toISOString(), // 60s lease
      correlationId
    };

    this.activeLeases.set(jobId, lease);
    logger.info(`Leased job ${jobId} for asset ${assetId}`, { jobId, correlationId });

    return lease;
  }

  releaseLease(jobId) {
    if (this.activeLeases.has(jobId)) {
      this.activeLeases.delete(jobId);
      logger.info(`Released lease for job ${jobId}`);
      return true;
    }
    return false;
  }

  getMetrics() {
    return {
      activeLeasesCount: this.activeLeases.size,
      retriedJobsCount: this.retryTracker.size,
      isProcessing: this.isProcessing
    };
  }

  async stop() {
    this.isProcessing = false;
    this.activeLeases.clear();
    this.retryTracker.clear();
    logger.info('Scan job orchestrator consumer stopped.');
  }
}
