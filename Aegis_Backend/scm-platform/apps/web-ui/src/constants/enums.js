export const TECHNOLOGY_TYPES = ['linux', 'windows', 'oracle', 'mssql', 'postgresql', 'mysql', 'network', 'middleware', 'cloud', 'other'];
export const ENVIRONMENTS = ['prod', 'uat', 'dev', 'test', 'dr', 'preprod', 'qa', 'local'];
export const CRITICALITIES = ['critical', 'high', 'medium', 'low'];
export const ASSET_STATUSES = ['active', 'inactive', 'decommissioned', 'suspended'];
export const SEVERITY_LEVELS = ['critical', 'high', 'medium', 'low', 'info'];
export const FINDING_STATUSES = [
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

export const FINDING_STATUS_TRANSITIONS = {
  open: ['assigned', 'in_progress', 'false_positive', 'fixed_pending_validation'],
  assigned: ['in_progress', 'fixed_pending_validation', 'open'],
  in_progress: ['fixed_pending_validation', 'assigned'],
  reopened: ['assigned', 'in_progress', 'fixed_pending_validation'],
  fixed_pending_validation: ['closed'],
};
