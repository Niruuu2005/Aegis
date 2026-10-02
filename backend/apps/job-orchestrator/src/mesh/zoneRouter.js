import { createLogger } from '@aegis/logger';

const logger = createLogger('job-orchestrator:zoneRouter');

export class ZoneRouter {
  constructor({ heartbeatTimeoutMs = 60000 } = {}) {
    this.collectors = new Map(); // collectorId -> collectorInfo
    this.heartbeatTimeoutMs = heartbeatTimeoutMs;
  }

  /**
   * Registers or updates a collector worker in the mesh.
   */
  registerCollector({
    collectorId,
    zone = 'default',
    capabilities = ['ssh'],
    hostname = 'localhost',
    maxConcurrency = 10,
    metadata = {}
  }) {
    if (!collectorId) {
      throw new Error('collectorId is required for mesh registration');
    }

    const existing = this.collectors.get(collectorId);
    const collector = {
      collectorId,
      zone: zone.toLowerCase(),
      capabilities: Array.isArray(capabilities) ? capabilities.map(c => c.toLowerCase()) : ['ssh'],
      hostname,
      maxConcurrency: Math.max(1, parseInt(maxConcurrency, 10) || 10),
      activeJobs: existing ? existing.activeJobs : 0,
      registeredAt: existing ? existing.registeredAt : new Date().toISOString(),
      lastHeartbeat: new Date().toISOString(),
      status: 'HEALTHY',
      metadata
    };

    this.collectors.set(collectorId, collector);
    logger.info('Registered collector in mesh cluster', {
      collectorId,
      zone: collector.zone,
      capabilities: collector.capabilities,
      maxConcurrency: collector.maxConcurrency
    });

    return collector;
  }

  /**
   * Records heartbeat for a collector.
   */
  recordHeartbeat(collectorId) {
    const collector = this.collectors.get(collectorId);
    if (!collector) return false;

    collector.lastHeartbeat = new Date().toISOString();
    collector.status = 'HEALTHY';
    return true;
  }

  /**
   * Marks job lease assignment on collector.
   */
  incrementJob(collectorId) {
    const collector = this.collectors.get(collectorId);
    if (collector) {
      collector.activeJobs = (collector.activeJobs || 0) + 1;
    }
  }

  /**
   * Marks job lease completion on collector.
   */
  decrementJob(collectorId) {
    const collector = this.collectors.get(collectorId);
    if (collector && collector.activeJobs > 0) {
      collector.activeJobs--;
    }
  }

  /**
   * Evaluates collectors for timeout and marks STALE or UNHEALTHY.
   */
  pruneStaleCollectors() {
    const now = Date.now();
    for (const [id, c] of this.collectors.entries()) {
      const last = new Date(c.lastHeartbeat).getTime();
      if (now - last > this.heartbeatTimeoutMs) {
        c.status = 'UNHEALTHY';
        logger.warn(`Collector ${id} heartbeat timed out, marked UNHEALTHY`, {
          collectorId: id,
          zone: c.zone,
          lastHeartbeat: c.lastHeartbeat
        });
      }
    }
  }

  /**
   * Routes a scan job to the optimal collector based on target zone and protocol capability.
   */
  routeJob({ targetZone = 'default', requiredProtocol = 'ssh', allowCrossZone = true } = {}) {
    this.pruneStaleCollectors();

    const normalizedZone = (targetZone || 'default').toLowerCase();
    const normalizedProto = (requiredProtocol || 'ssh').toLowerCase();

    // 1. Find healthy collectors in matching zone supporting the protocol
    let candidateCollectors = Array.from(this.collectors.values()).filter(c =>
      c.status === 'HEALTHY' &&
      c.zone === normalizedZone &&
      c.capabilities.includes(normalizedProto) &&
      c.activeJobs < c.maxConcurrency
    );

    let isDirectMatch = true;

    // 2. Fall back to default zone or cross-zone collectors if permitted
    if (candidateCollectors.length === 0 && allowCrossZone) {
      candidateCollectors = Array.from(this.collectors.values()).filter(c =>
        c.status === 'HEALTHY' &&
        (c.zone === 'default' || c.zone === 'all') &&
        c.capabilities.includes(normalizedProto) &&
        c.activeJobs < c.maxConcurrency
      );
      isDirectMatch = false;
    }

    if (candidateCollectors.length === 0) {
      return {
        routed: false,
        reason: `No healthy collector available in zone "${normalizedZone}" supporting protocol "${normalizedProto}"`,
        targetZone: normalizedZone,
        requiredProtocol: normalizedProto
      };
    }

    // 3. Select collector with lowest load ratio (activeJobs / maxConcurrency)
    candidateCollectors.sort((a, b) => {
      const loadA = a.activeJobs / a.maxConcurrency;
      const loadB = b.activeJobs / b.maxConcurrency;
      return loadA - loadB;
    });

    const selected = candidateCollectors[0];
    this.incrementJob(selected.collectorId);

    logger.info('Routed job to mesh collector', {
      collectorId: selected.collectorId,
      assignedZone: selected.zone,
      targetZone: normalizedZone,
      isDirectMatch,
      load: `${selected.activeJobs}/${selected.maxConcurrency}`
    });

    return {
      routed: true,
      collectorId: selected.collectorId,
      zone: selected.zone,
      isDirectMatch,
      routingKey: `scm.scan.jobs.${selected.zone}`,
      activeJobs: selected.activeJobs,
      maxConcurrency: selected.maxConcurrency
    };
  }

  /**
   * Returns current mesh clustering topology matrix.
   */
  getMeshTopology() {
    this.pruneStaleCollectors();

    const zonesMap = new Map();
    let totalHealthy = 0;
    let totalCapacity = 0;
    let activeWorkload = 0;

    for (const c of this.collectors.values()) {
      if (!zonesMap.has(c.zone)) {
        zonesMap.set(c.zone, []);
      }
      zonesMap.get(c.zone).push({
        collectorId: c.collectorId,
        hostname: c.hostname,
        capabilities: c.capabilities,
        status: c.status,
        activeJobs: c.activeJobs,
        maxConcurrency: c.maxConcurrency,
        lastHeartbeat: c.lastHeartbeat
      });

      if (c.status === 'HEALTHY') totalHealthy++;
      totalCapacity += c.maxConcurrency;
      activeWorkload += c.activeJobs;
    }

    const zones = [];
    for (const [zoneName, collectors] of zonesMap.entries()) {
      zones.push({
        zone: zoneName,
        collectorCount: collectors.length,
        collectors
      });
    }

    return {
      totalZones: zones.length,
      totalCollectors: this.collectors.size,
      healthyCollectors: totalHealthy,
      clusterCapacity: totalCapacity,
      activeWorkload,
      zones
    };
  }
}

export const zoneRouter = new ZoneRouter();
