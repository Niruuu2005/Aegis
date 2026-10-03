import { Topology } from '@aegis/messaging';
import { zoneRouter as defaultZoneRouter } from '../mesh/zoneRouter.js';
import { bandwidthLimiter as defaultBandwidthLimiter } from '../limiter/bandwidthLimiter.js';
import { createLogger } from '@aegis/logger';

const logger = createLogger('job-orchestrator:service');

export class OrchestratorService {
  constructor(brokerClient, { maxRetries = 3, zoneRouter = defaultZoneRouter, bandwidthLimiter = defaultBandwidthLimiter } = {}) {
    this.brokerClient = brokerClient;
    this.maxRetries = maxRetries;
    this.zoneRouter = zoneRouter;
    this.bandwidthLimiter = bandwidthLimiter;
    this.activeLeases = new Map(); // jobId -> leaseDetails
    this.retryTracker = new Map(); // jobId -> attemptCount
    this.consumerTag = null;
    this.isProcessing = false;

    // Register local default collector if mesh is unpopulated
    if (this.zoneRouter.collectors.size === 0) {
      this.zoneRouter.registerCollector({
        collectorId: 'collector-primary-default',
        zone: 'default',
        capabilities: ['ssh', 'winrm'],
        hostname: 'collector-01',
        maxConcurrency: 20
      });
    }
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

    // 1. Adaptive bandwidth & subnet concurrency check (Domain 4.16)
    const ip = payload.ipAddress || payload.assetIp || '127.0.0.1';
    const throttleResult = this.bandwidthLimiter.acquireToken(ip, jobId);
    if (!throttleResult.acquired) {
      logger.warn(`Subnet throttling engaged for IP ${ip}: ${throttleResult.reason}`, {
        jobId,
        subnet: throttleResult.subnet
      });
      throw new Error(`THROTTLED: ${throttleResult.reason} on subnet ${throttleResult.subnet}`);
    }

    // 2. Distributed collector mesh routing (Domain 4.15)
    const routingDecision = this.zoneRouter.routeJob({
      targetZone: payload.networkZone || payload.zone || 'default',
      requiredProtocol: payload.protocol || 'ssh'
    });

    // Record lease
    const lease = {
      jobId,
      assetId,
      policyId,
      collectorId: routingDecision.routed ? routingDecision.collectorId : null,
      zone: routingDecision.zone || 'default',
      routingKey: routingDecision.routingKey || 'scm.scan.jobs',
      subnet: throttleResult.subnet,
      leasedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60000).toISOString(), // 60s lease
      correlationId
    };

    this.activeLeases.set(jobId, lease);
    logger.info(`Leased job ${jobId} for asset ${assetId} via collector ${lease.collectorId} (zone: ${lease.zone})`, {
      jobId,
      collectorId: lease.collectorId,
      zone: lease.zone,
      subnet: lease.subnet,
      correlationId
    });

    // 3. Dispatch leased job to Collector Queue (scm.collector.jobs)
    if (this.brokerClient && typeof this.brokerClient.publishCollectorJob === 'function') {
      try {
        const collectorPayload = {
          ...payload,
          collectorId: lease.collectorId,
          zone: lease.zone,
          leasedAt: lease.leasedAt
        };
        await this.brokerClient.publishCollectorJob(collectorPayload, { correlationId });
        logger.info(`Dispatched job ${jobId} to collector queue (zone: ${lease.zone})`, { jobId, collectorId: lease.collectorId });
      } catch (dispatchErr) {
        logger.warn(`Failed to dispatch job ${jobId} to collector queue: ${dispatchErr.message}`);
      }
    }

    return lease;
  }

  releaseLease(jobId) {
    if (this.activeLeases.has(jobId)) {
      const lease = this.activeLeases.get(jobId);
      this.bandwidthLimiter.releaseToken(jobId);
      if (lease.collectorId) {
        this.zoneRouter.decrementJob(lease.collectorId);
      }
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
      isProcessing: this.isProcessing,
      meshTopology: this.zoneRouter.getMeshTopology(),
      throttlingMetrics: this.bandwidthLimiter.getSubnetMetrics()
    };
  }

  async stop() {
    this.isProcessing = false;
    this.activeLeases.clear();
    this.retryTracker.clear();
    logger.info('Scan job orchestrator consumer stopped.');
  }
}
