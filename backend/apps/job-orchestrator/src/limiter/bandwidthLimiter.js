import { createLogger } from '@aegis/logger';

const logger = createLogger('job-orchestrator:bandwidthLimiter');

export class BandwidthLimiter {
  constructor({
    maxConcurrentPerSubnet = 2,
    maxConcurrentGlobal = 50,
    defaultSubnetMaskBits = 24
  } = {}) {
    this.maxConcurrentPerSubnet = maxConcurrentPerSubnet;
    this.maxConcurrentGlobal = maxConcurrentGlobal;
    this.defaultSubnetMaskBits = defaultSubnetMaskBits;

    // subnetCIDR -> Set of active jobIds
    this.activeJobsBySubnet = new Map();
    // jobId -> subnetCIDR
    this.jobToSubnet = new Map();
  }

  /**
   * Normalizes an IP address into a subnet CIDR string.
   */
  getSubnetKey(ipAddress, maskBits = this.defaultSubnetMaskBits) {
    if (!ipAddress || typeof ipAddress !== 'string') {
      return '0.0.0.0/0';
    }

    const trimmed = ipAddress.trim();

    // IPv4 normalization
    if (trimmed.includes('.')) {
      const octets = trimmed.split('.').map(o => parseInt(o, 10));
      if (octets.length !== 4 || octets.some(o => isNaN(o) || o < 0 || o > 255)) {
        return '0.0.0.0/0';
      }

      if (maskBits === 24) {
        return `${octets[0]}.${octets[1]}.${octets[2]}.0/24`;
      } else if (maskBits === 16) {
        return `${octets[0]}.${octets[1]}.0.0/16`;
      } else if (maskBits === 8) {
        return `${octets[0]}.0.0.0/8`;
      } else if (maskBits === 32) {
        return `${octets.join('.')}/32`;
      }

      return `${octets[0]}.${octets[1]}.${octets[2]}.0/24`;
    }

    // IPv6 prefix normalization
    if (trimmed.includes(':')) {
      const parts = trimmed.split(':');
      const prefix = parts.slice(0, 4).join(':');
      return `${prefix}::/64`;
    }

    return 'unknown-network';
  }

  /**
   * Attempts to acquire an execution token for the target IP's subnet.
   */
  acquireToken(ipAddress, jobId) {
    if (!jobId) {
      throw new Error('jobId is required to acquire bandwidth limiter token');
    }

    // Check if job already holds token
    if (this.jobToSubnet.has(jobId)) {
      const subnet = this.jobToSubnet.get(jobId);
      return {
        acquired: true,
        subnet,
        activeSubnetJobs: this.activeJobsBySubnet.get(subnet)?.size || 1,
        totalActiveJobs: this.jobToSubnet.size
      };
    }

    // Check global concurrency ceiling
    if (this.jobToSubnet.size >= this.maxConcurrentGlobal) {
      logger.warn('Global scan concurrency limit reached', {
        jobId,
        globalActive: this.jobToSubnet.size,
        limit: this.maxConcurrentGlobal
      });
      return {
        acquired: false,
        reason: 'GLOBAL_CONCURRENCY_LIMIT_EXCEEDED',
        activeSubnetJobs: 0,
        totalActiveJobs: this.jobToSubnet.size,
        retryAfterMs: 5000
      };
    }

    const subnet = this.getSubnetKey(ipAddress);
    if (!this.activeJobsBySubnet.has(subnet)) {
      this.activeJobsBySubnet.set(subnet, new Set());
    }

    const subnetSet = this.activeJobsBySubnet.get(subnet);

    // Check subnet concurrency threshold
    if (subnetSet.size >= this.maxConcurrentPerSubnet) {
      logger.info('Subnet bandwidth throttle engaged', {
        jobId,
        ipAddress,
        subnet,
        activeSubnetJobs: subnetSet.size,
        maxLimit: this.maxConcurrentPerSubnet
      });

      return {
        acquired: false,
        reason: 'SUBNET_CONCURRENCY_LIMIT_EXCEEDED',
        subnet,
        activeSubnetJobs: subnetSet.size,
        totalActiveJobs: this.jobToSubnet.size,
        retryAfterMs: 3000
      };
    }

    // Acquire token
    subnetSet.add(jobId);
    this.jobToSubnet.set(jobId, subnet);

    logger.debug('Bandwidth token acquired for subnet', {
      jobId,
      subnet,
      activeSubnetJobs: subnetSet.size,
      totalActiveJobs: this.jobToSubnet.size
    });

    return {
      acquired: true,
      subnet,
      activeSubnetJobs: subnetSet.size,
      totalActiveJobs: this.jobToSubnet.size
    };
  }

  /**
   * Releases an execution token when scan finishes.
   */
  releaseToken(jobId) {
    if (!jobId || !this.jobToSubnet.has(jobId)) {
      return { released: false, reason: 'Job held no active bandwidth token' };
    }

    const subnet = this.jobToSubnet.get(jobId);
    this.jobToSubnet.delete(jobId);

    const subnetSet = this.activeJobsBySubnet.get(subnet);
    if (subnetSet) {
      subnetSet.delete(jobId);
      if (subnetSet.size === 0) {
        this.activeJobsBySubnet.delete(subnet);
      }
    }

    logger.debug('Bandwidth token released', {
      jobId,
      subnet,
      remainingSubnetJobs: subnetSet?.size || 0,
      totalActiveJobs: this.jobToSubnet.size
    });

    return {
      released: true,
      subnet,
      remainingSubnetJobs: subnetSet?.size || 0,
      totalActiveJobs: this.jobToSubnet.size
    };
  }

  /**
   * Returns current bandwidth throttling metrics across all monitored subnets.
   */
  getSubnetMetrics() {
    const subnets = [];
    for (const [subnet, jobSet] of this.activeJobsBySubnet.entries()) {
      subnets.push({
        subnet,
        activeJobs: jobSet.size,
        maxAllowed: this.maxConcurrentPerSubnet,
        utilizationPct: Math.round((jobSet.size / this.maxConcurrentPerSubnet) * 100)
      });
    }

    return {
      totalMonitoredSubnets: this.activeJobsBySubnet.size,
      globalActiveJobs: this.jobToSubnet.size,
      globalLimit: this.maxConcurrentGlobal,
      maxPerSubnet: this.maxConcurrentPerSubnet,
      subnets
    };
  }
}

export const bandwidthLimiter = new BandwidthLimiter();
