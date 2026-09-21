const {
  TECHNOLOGY_TYPES,
  ENVIRONMENTS,
  CRITICALITIES,
  ASSET_STATUSES,
  POLICY_STATUSES,
  SEVERITY_LEVELS
} = require('../../../packages/shared-enums');

const net = require('node:net');

const TECHNOLOGY_TYPE_SET = new Set(TECHNOLOGY_TYPES);
const ENVIRONMENT_SET = new Set(ENVIRONMENTS);
const CRITICALITY_SET = new Set(CRITICALITIES);
const ASSET_STATUS_SET = new Set(ASSET_STATUSES);
const POLICY_STATUS_SET = new Set(POLICY_STATUSES);
const SEVERITY_SET = new Set(SEVERITY_LEVELS);

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFqdn(value) {
  if (!nonEmptyString(value)) {
    return false;
  }
  return /^(?=.{1,253}$)([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/.test(value);
}

function isValidUuid(id) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

const ASSET_ALLOWED_FIELDS = new Set([
  'hostname',
  'fqdn',
  'ip_address',
  'technology_type',
  'environment',
  'criticality',
  'owner_user_id',
  'fallback_owner_user_id',
  'status',
  'tags',
  'source',
  'source_external_id'
]);

function validateAssetInput(input, { partial = false } = {}) {
  const errors = [];

  for (const key of Object.keys(input || {})) {
    if (!ASSET_ALLOWED_FIELDS.has(key)) {
      errors.push({ field: key, issue: 'unsupported field' });
    }
  }

  function required(field) {
    if (!partial && !nonEmptyString(input[field])) {
      errors.push({ field, issue: 'required' });
    }
  }

  required('hostname');
  required('technology_type');
  required('environment');
  required('criticality');
  required('owner_user_id');

  if (input.hostname !== undefined && !nonEmptyString(input.hostname)) {
    errors.push({ field: 'hostname', issue: 'must be a non-empty string' });
  }

  if (input.technology_type !== undefined && !TECHNOLOGY_TYPE_SET.has(input.technology_type)) {
    errors.push({ field: 'technology_type', issue: 'unsupported technology type' });
  }

  if (input.environment !== undefined && !ENVIRONMENT_SET.has(input.environment)) {
    errors.push({ field: 'environment', issue: 'unsupported environment' });
  }

  if (input.criticality !== undefined && !CRITICALITY_SET.has(input.criticality)) {
    errors.push({ field: 'criticality', issue: 'unsupported criticality' });
  }

  if (input.status !== undefined && !ASSET_STATUS_SET.has(input.status)) {
    errors.push({ field: 'status', issue: 'unsupported status' });
  }

  if (input.ip_address !== undefined && input.ip_address !== null && input.ip_address !== '' && net.isIP(input.ip_address) === 0) {
    errors.push({ field: 'ip_address', issue: 'must be a valid IPv4 or IPv6 address' });
  }

  if (input.fqdn !== undefined && input.fqdn !== null && input.fqdn !== '' && !isFqdn(input.fqdn)) {
    errors.push({ field: 'fqdn', issue: 'must be a valid hostname or FQDN' });
  }

  if (input.environment === 'prod' && !nonEmptyString(input.fallback_owner_user_id)) {
    errors.push({ field: 'fallback_owner_user_id', issue: 'required for production assets' });
  }

  if (input.tags !== undefined && (input.tags === null || typeof input.tags !== 'object' || Array.isArray(input.tags))) {
    errors.push({ field: 'tags', issue: 'must be an object' });
  }

  return errors;
}

function validateAssetGroupInput(input) {
  const errors = [];

  if (!nonEmptyString(input.name)) {
    errors.push({ field: 'name', issue: 'required' });
  }

  if (!['static', 'dynamic'].includes(input.type)) {
    errors.push({ field: 'type', issue: 'must be static or dynamic' });
  }

  if (input.type === 'static' && input.asset_ids !== undefined && !Array.isArray(input.asset_ids)) {
    errors.push({ field: 'asset_ids', issue: 'must be an array' });
  }

  if (input.type === 'dynamic') {
    if (!input.query || typeof input.query !== 'object' || Array.isArray(input.query)) {
      errors.push({ field: 'query', issue: 'required for dynamic groups' });
    } else {
      try {
        const { buildDynamicAssetFilter } = require('./dynamic-query');
        buildDynamicAssetFilter(input.query);
      } catch (err) {
        errors.push({ field: 'query', issue: err.message });
      }
    }
  }

  return errors;
}

function validatePolicyInput(input, { partial = false } = {}) {
  const errors = [];

  if (!partial && !nonEmptyString(input.name)) {
    errors.push({ field: 'name', issue: 'required' });
  }

  if (input.name !== undefined && !nonEmptyString(input.name)) {
    errors.push({ field: 'name', issue: 'must be a non-empty string' });
  }

  if (!partial && !nonEmptyString(input.technology_type)) {
    errors.push({ field: 'technology_type', issue: 'required' });
  }

  if (input.technology_type !== undefined && !TECHNOLOGY_TYPE_SET.has(input.technology_type)) {
    errors.push({ field: 'technology_type', issue: 'unsupported technology type' });
  }

  if (input.status !== undefined && !POLICY_STATUS_SET.has(input.status)) {
    errors.push({ field: 'status', issue: 'unsupported status' });
  }

  return errors;
}

function validatePolicyVersionInput(input = {}) {
  const errors = [];

  if (input.change_summary !== undefined && !nonEmptyString(input.change_summary)) {
    errors.push({ field: 'change_summary', issue: 'must be a non-empty string' });
  }

  return errors;
}

function validateControlInput(input = {}, { partial = false } = {}) {
  const errors = [];
  if (!partial && !nonEmptyString(input.control_code)) {
    errors.push({ field: 'control_code', issue: 'required' });
  }
  if (!partial && !nonEmptyString(input.title)) {
    errors.push({ field: 'title', issue: 'required' });
  }
  if (!partial && (!nonEmptyString(input.severity) || !SEVERITY_SET.has(input.severity))) {
    errors.push({ field: 'severity', issue: 'must be critical, high, medium, low, or info' });
  }
  if (partial && input.severity !== undefined && !SEVERITY_SET.has(input.severity)) {
    errors.push({ field: 'severity', issue: 'must be critical, high, medium, low, or info' });
  }
  if (input.enabled !== undefined && typeof input.enabled !== 'boolean') {
    errors.push({ field: 'enabled', issue: 'must be a boolean' });
  }
  return errors;
}

function validateExceptionInput(input = {}) {
  const errors = [];
  if (!nonEmptyString(input.finding_id)) {
    errors.push({ field: 'finding_id', issue: 'required' });
  }
  if (!nonEmptyString(input.reason)) {
    errors.push({ field: 'reason', issue: 'required' });
  }
  if (!nonEmptyString(input.business_justification)) {
    errors.push({ field: 'business_justification', issue: 'required' });
  }
  if (!nonEmptyString(input.compensating_control)) {
    errors.push({ field: 'compensating_control', issue: 'required' });
  }
  if (!nonEmptyString(input.valid_until)) {
    errors.push({ field: 'valid_until', issue: 'required' });
  } else {
    const until = new Date(input.valid_until);
    if (Number.isNaN(until.getTime()) || until.getTime() <= Date.now()) {
      errors.push({ field: 'valid_until', issue: 'must be a future timestamp' });
    }
  }
  return errors;
}

module.exports = {
  validateAssetGroupInput,
  validateAssetInput,
  validatePolicyInput,
  validatePolicyVersionInput,
  validateControlInput,
  validateExceptionInput,
  isValidUuid,
  TECHNOLOGY_TYPES,
  ENVIRONMENTS,
  CRITICALITIES,
  SEVERITY_LEVELS
};
