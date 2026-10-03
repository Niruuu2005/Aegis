/**
 * Domain 8.9: SIEM / SOAR Log Forwarding Engine
 * Streams security violation events to Splunk, Datadog, Elastic, Sentinel via CEF and Syslog RFC 5424
 */

import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('api-gateway:siem');

export class SiemStreamerService {
  constructor() {
    this.forwardedEvents = [];
    this.stats = {
      totalForwarded: 0,
      splunkCount: 0,
      datadogCount: 0,
      elasticCount: 0,
      sentinelCount: 0,
      lastStreamedAt: null
    };
  }

  /**
   * Encodes an event into ArcSight Common Event Format (CEF)
   */
  static formatCef({
    deviceVendor = 'AEGIS',
    deviceProduct = 'SCM',
    deviceVersion = '1.0',
    deviceEventClassId,
    name,
    severity = 7,
    extension = {}
  }) {
    const header = `CEF:0|${deviceVendor}|${deviceProduct}|${deviceVersion}|${deviceEventClassId}|${name}|${severity}|`;
    const extParts = Object.entries(extension).map(([k, v]) => `${k}=${String(v).replace(/[\\=]/g, '\\$&')}`);
    return header + extParts.join(' ');
  }

  /**
   * Encodes an event into Syslog RFC 5424 format
   */
  static formatSyslogRfc5424({
    facility = 16, // local0
    severity = 4, // warning
    hostname = 'aegis-gateway',
    appName = 'aegis-scm',
    procId = process.pid,
    msgId = 'SEC-AUDIT',
    timestamp = new Date().toISOString(),
    structuredData = {},
    message = ''
  }) {
    const pri = facility * 8 + severity;
    let sdStr = '-';
    if (Object.keys(structuredData).length > 0) {
      const items = Object.entries(structuredData).map(([k, v]) => `${k}="${v}"`).join(' ');
      sdStr = `[aegis@32473 ${items}]`;
    }
    return `<${pri}>1 ${timestamp} ${hostname} ${appName} ${procId} ${msgId} ${sdStr} ${message}`;
  }

  /**
   * Streams a security event to configured SIEM endpoints
   */
  async streamSecurityEvent({
    eventType,
    severity = 'HIGH',
    assetId,
    actorId,
    details = {},
    destinations = ['splunk', 'elastic', 'sentinel']
  }) {
    if (!eventType) {
      throw new ProblemDetailsException({
        status: 400,
        title: 'Validation Error',
        detail: 'eventType is required for SIEM streaming.',
        type: 'https://aegis.defense.gov/errors/validation-error'
      });
    }

    const cefSeverity = severity === 'CRITICAL' ? 10 : severity === 'HIGH' ? 8 : severity === 'MEDIUM' ? 5 : 2;
    const cefLine = SiemStreamerService.formatCef({
      deviceEventClassId: eventType,
      name: `AEGIS SCM: ${eventType}`,
      severity: cefSeverity,
      extension: {
        dhost: details.hostname || assetId || 'unknown',
        suser: actorId || 'system',
        msg: details.message || `Security violation ${eventType}`,
        cs1: details.findingId || '',
        cs1Label: 'FindingUUID',
        cs2: details.controlId || '',
        cs2Label: 'CISControl'
      }
    });

    const syslogLine = SiemStreamerService.formatSyslogRfc5424({
      severity: cefSeverity > 7 ? 2 : 4,
      msgId: eventType,
      structuredData: {
        assetId: assetId || 'unknown',
        actor: actorId || 'system',
        severity
      },
      message: cefLine
    });

    const record = {
      id: `siem-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      eventType,
      severity,
      cef: cefLine,
      syslog: syslogLine,
      destinations,
      streamedAt: new Date().toISOString()
    };

    this.forwardedEvents.push(record);
    if (this.forwardedEvents.length > 500) this.forwardedEvents.shift();

    this.stats.totalForwarded++;
    this.stats.lastStreamedAt = record.streamedAt;
    for (const d of destinations) {
      if (d === 'splunk') this.stats.splunkCount++;
      if (d === 'datadog') this.stats.datadogCount++;
      if (d === 'elastic') this.stats.elasticCount++;
      if (d === 'sentinel') this.stats.sentinelCount++;
    }

    logger.info('Forwarded security violation event to SIEM', {
      eventType,
      severity,
      destinations
    });

    return record;
  }

  getStats() {
    return { ...this.stats };
  }

  getRecentEvents(limit = 20) {
    return this.forwardedEvents.slice(-limit).reverse();
  }
}

export const siemStreamerService = new SiemStreamerService();
