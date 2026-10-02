/**
 * @aegis/contracts
 * Core data contracts, enums, response formats, and RFC 7807 problem details.
 */

export const AssetStatus = Object.freeze({
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  SUSPENDED: 'SUSPENDED',
  DECOMMISSIONED: 'DECOMMISSIONED'
});

export const AssetCriticality = Object.freeze({
  TIER_0: 'tier_0', // Critical infrastructure (Domain Controllers, core DBs)
  TIER_1: 'tier_1', // High impact production
  TIER_2: 'tier_2', // Medium impact internal
  TIER_3: 'tier_3'  // Low impact / non-sensitive
});

export const TargetType = Object.freeze({
  LINUX: 'linux',
  WINDOWS: 'windows',
  DATABASE: 'database',
  NETWORK: 'network',
  KUBERNETES: 'kubernetes',
  CLOUD: 'cloud'
});

export const PolicyStatus = Object.freeze({
  DRAFT: 'draft',
  PUBLISHED: 'published',
  DEPRECATED: 'deprecated'
});

export const ControlSeverity = Object.freeze({
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  CRITICAL: 'critical'
});

export const PlatformType = Object.freeze({
  LINUX: 'linux',
  WINDOWS: 'windows',
  DATABASE: 'database',
  NETWORK: 'network',
  KUBERNETES: 'kubernetes',
  CLOUD: 'cloud'
});

export const AssertionOperator = Object.freeze({
  EQUALS: 'equals',
  NOT_EQUALS: 'not_equals',
  CONTAINS: 'contains',
  REGEX_MATCH: 'regex_match',
  NUMERIC_GTE: 'numeric_gte',
  NUMERIC_LTE: 'numeric_lte',
  IN_LIST: 'in_list'
});

export const MappingStrength = Object.freeze({
  DIRECT: 'direct',
  PARTIAL: 'partial',
  RELATED: 'related'
});

export const ComplianceFramework = Object.freeze({
  CIS: 'CIS',
  NIST: 'NIST',
  PCI_DSS: 'PCI-DSS',
  ISO_27001: 'ISO-27001'
});

export const ScanJobStatus = Object.freeze({
  PENDING: 'PENDING',
  QUEUED: 'QUEUED',
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED'
});

export const ScanTriggerType = Object.freeze({
  AD_HOC: 'ad_hoc',
  SCHEDULED: 'scheduled',
  API: 'api'
});

export const FindingStatus = Object.freeze({
  OPEN: 'OPEN',
  UNDER_REVIEW: 'UNDER_REVIEW',
  EXCEPTION_GRANTED: 'EXCEPTION_GRANTED',
  FIXED_PENDING_VALIDATION: 'FIXED_PENDING_VALIDATION',
  CLOSED: 'CLOSED'
});

export const FindingSeverity = Object.freeze({
  CRITICAL: 'CRITICAL',
  HIGH: 'HIGH',
  MEDIUM: 'MEDIUM',
  LOW: 'LOW'
});

export const ExposureLevel = Object.freeze({
  INTERNET_FACING: 'internet_facing',
  INTERNAL_PROD: 'internal_prod',
  INTERNAL_STAGING: 'internal_staging',
  ISOLATED: 'isolated'
});

export const ExceptionStatus = Object.freeze({
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  EXPIRED: 'EXPIRED'
});

export const RemediationFormat = Object.freeze({
  ANSIBLE: 'ansible',
  BASH: 'bash',
  POWERSHELL: 'powershell'
});

/**
 * Creates a standard success response envelope
 */
export function successResponse(data, meta = {}) {
  return {
    success: true,
    data,
    meta: {
      timestamp: new Date().toISOString(),
      ...meta
    }
  };
}

/**
 * RFC 7807 Problem Details representation for HTTP API errors
 */
export class ProblemDetailsException extends Error {
  constructor({ type, title, status, detail, instance, correlationId, invalidParams }) {
    super(detail || title);
    this.name = 'ProblemDetailsException';
    this.type = type || 'about:blank';
    this.title = title;
    this.status = status || 500;
    this.detail = detail;
    this.instance = instance;
    this.correlationId = correlationId;
    this.invalidParams = invalidParams;
  }

  toJSON() {
    const obj = {
      type: this.type,
      title: this.title,
      status: this.status,
      detail: this.detail,
      instance: this.instance
    };
    if (this.correlationId) obj.correlationId = this.correlationId;
    if (this.invalidParams) obj.invalidParams = this.invalidParams;
    return obj;
  }
}

/**
 * Validates Vault URI pattern: vault://<path>
 */
export function isValidVaultUri(uri) {
  if (!uri || typeof uri !== 'string') return false;
  return uri.startsWith('vault://') && uri.length > 8;
}

/**
 * Validates UUID v4
 */
export function isValidUuid(str) {
  if (!str || typeof str !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
}
