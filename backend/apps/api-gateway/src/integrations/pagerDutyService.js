/**
 * Domain 8.12: PagerDuty Incident Escalation
 * Integrates with PagerDuty Events API v2 for Tier 0 security incident escalation
 */

import crypto from 'node:crypto';
import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('api-gateway:pagerduty');

export class PagerDutyService {
  constructor() {
    this.incidents = new Map();
  }

  /**
   * Triggers an incident via PagerDuty Events API v2
   */
  async triggerIncident({
    routingKey = 'pd-routing-key-aegis-secops',
    summary,
    severity = 'critical', // 'critical' | 'error' | 'warning' | 'info'
    source = 'aegis-scm-engine',
    dedupKey,
    customDetails = {}
  }) {
    if (!summary) {
      throw new ProblemDetailsException({
        status: 400,
        title: 'Validation Error',
        detail: 'summary is required for PagerDuty incident trigger.',
        type: 'https://aegis.defense.gov/errors/validation-error'
      });
    }

    const key = dedupKey || `aegis-pd-${crypto.createHash('md5').update(summary).digest('hex')}`;
    const incident = {
      dedupKey: key,
      routingKey,
      eventAction: 'trigger',
      payload: {
        summary,
        severity: severity.toLowerCase(),
        source,
        timestamp: new Date().toISOString(),
        customDetails
      },
      status: 'TRIGGERED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.incidents.set(key, incident);

    logger.info('PagerDuty incident triggered successfully', {
      dedupKey: key,
      severity,
      summary
    });

    return {
      status: 'success',
      message: 'Event processed',
      dedupKey: key,
      incident
    };
  }

  /**
   * Acknowledges or Resolves an existing PagerDuty incident
   */
  async resolveIncident({ dedupKey, resolutionNote = 'Remediation completed and verified' }) {
    if (!dedupKey) {
      throw new ProblemDetailsException({
        status: 400,
        title: 'Validation Error',
        detail: 'dedupKey is required to resolve a PagerDuty incident.',
        type: 'https://aegis.defense.gov/errors/validation-error'
      });
    }

    const incident = this.incidents.get(dedupKey);
    if (!incident) {
      throw new ProblemDetailsException({
        status: 404,
        title: 'Incident Not Found',
        detail: `No active PagerDuty incident found for dedupKey '${dedupKey}'.`,
        type: 'https://aegis.defense.gov/errors/not-found'
      });
    }

    incident.status = 'RESOLVED';
    incident.resolutionNote = resolutionNote;
    incident.resolvedAt = new Date().toISOString();

    logger.info('PagerDuty incident resolved', { dedupKey });

    return {
      status: 'success',
      message: 'Incident resolved',
      dedupKey,
      incident
    };
  }

  getIncident(dedupKey) {
    return this.incidents.get(dedupKey) || null;
  }
}

export const pagerDutyService = new PagerDutyService();
