const TECHNOLOGY_TYPES = ['linux', 'windows', 'oracle', 'mssql', 'postgresql', 'mysql', 'network', 'middleware', 'cloud', 'other'];
const ENVIRONMENTS = ['prod', 'uat', 'dev', 'test', 'dr', 'preprod', 'qa', 'local'];
const CRITICALITIES = ['critical', 'high', 'medium', 'low'];
const ASSET_STATUSES = ['active', 'inactive', 'decommissioned', 'suspended'];
const POLICY_STATUSES = ['draft', 'active', 'retired'];
const SEVERITY_LEVELS = ['critical', 'high', 'medium', 'low', 'info'];
const FINDING_STATUSES = [
  'open',
  'assigned',
  'in_progress',
  'exception_requested',
  'exception_approved',
  'fixed_pending_validation',
  'closed',
  'reopened',
  'false_positive'
];

module.exports = {
  TECHNOLOGY_TYPES,
  ENVIRONMENTS,
  CRITICALITIES,
  ASSET_STATUSES,
  POLICY_STATUSES,
  SEVERITY_LEVELS,
  FINDING_STATUSES
};
