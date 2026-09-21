-- SCM Platform initial schema
-- Target: PostgreSQL 15+
-- Notes:
--   - Published policy versions are treated as immutable by application logic.
--   - Audited records use lifecycle statuses instead of hard deletes.
--   - Evidence payloads may be stored outside the database; this schema stores metadata and references.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  CREATE TYPE user_status AS ENUM ('active', 'disabled', 'locked');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE auth_provider AS ENUM ('local', 'saml', 'oidc', 'ldap');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE technology_type AS ENUM ('linux', 'windows', 'oracle', 'mssql', 'postgresql', 'mysql', 'network', 'middleware', 'cloud', 'other');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE environment_type AS ENUM ('prod', 'uat', 'dev', 'test', 'dr', 'preprod', 'qa', 'local');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE criticality_level AS ENUM ('critical', 'high', 'medium', 'low');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE asset_status AS ENUM ('active', 'inactive', 'decommissioned', 'suspended');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE asset_group_type AS ENUM ('static', 'dynamic');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE policy_status AS ENUM ('draft', 'active', 'retired');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE policy_version_status AS ENUM ('draft', 'published', 'retired');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE severity_level AS ENUM ('critical', 'high', 'medium', 'low', 'info');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE mapping_strength AS ENUM ('direct', 'partial', 'related');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE trigger_type AS ENUM ('manual', 'scheduled', 'api', 'system');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE scan_status AS ENUM ('queued', 'running', 'completed', 'completed_with_errors', 'failed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE scan_job_status AS ENUM ('queued', 'assigned_to_worker', 'credential_resolved', 'connecting', 'collecting_evidence', 'evaluating_controls', 'uploading_results', 'running', 'completed', 'failed', 'timeout', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE scan_result_state AS ENUM ('pass', 'fail', 'not_applicable', 'error', 'skipped');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE finding_status AS ENUM ('open', 'assigned', 'in_progress', 'exception_requested', 'exception_approved', 'fixed_pending_validation', 'closed', 'reopened', 'false_positive');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE remediation_status AS ENUM ('open', 'in_progress', 'pending_validation', 'done', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE exception_status AS ENUM ('requested', 'approved', 'rejected', 'expired', 'revoked');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE approval_decision AS ENUM ('approved', 'rejected', 'changes_requested');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE report_type AS ENUM ('compliance', 'risk', 'audit', 'exception', 'executive');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE report_format AS ENUM ('pdf', 'csv', 'xlsx', 'json');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT,
  status user_status NOT NULL DEFAULT 'active',
  auth_provider auth_provider NOT NULL DEFAULT 'local',
  external_subject TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  module TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id UUID NOT NULL REFERENCES app_users(id),
  role_id UUID NOT NULL REFERENCES roles(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id),
  permission_id UUID NOT NULL REFERENCES permissions(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hostname TEXT NOT NULL,
  fqdn TEXT,
  ip_address INET,
  technology_type technology_type NOT NULL,
  os_version TEXT,
  environment environment_type NOT NULL,
  criticality criticality_level NOT NULL,
  owner_user_id UUID NOT NULL REFERENCES app_users(id),
  fallback_owner_user_id UUID REFERENCES app_users(id),
  owner_group_name TEXT,
  status asset_status NOT NULL DEFAULT 'active',
  tags JSONB NOT NULL DEFAULT '{}'::jsonb,
  source TEXT NOT NULL DEFAULT 'manual',
  source_external_id TEXT,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT assets_hostname_not_blank CHECK (length(trim(hostname)) > 0)
);

CREATE TABLE IF NOT EXISTS asset_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  type asset_group_type NOT NULL,
  query JSONB,
  description TEXT,
  created_by UUID REFERENCES app_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT dynamic_group_requires_query CHECK (type <> 'dynamic' OR query IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS asset_group_members (
  asset_group_id UUID NOT NULL REFERENCES asset_groups(id),
  asset_id UUID NOT NULL REFERENCES assets(id),
  added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (asset_group_id, asset_id)
);

CREATE TABLE IF NOT EXISTS policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  technology_type technology_type NOT NULL,
  owner_user_id UUID REFERENCES app_users(id),
  status policy_status NOT NULL DEFAULT 'draft',
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT policies_name_not_blank CHECK (length(trim(name)) > 0)
);

CREATE TABLE IF NOT EXISTS policy_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id UUID NOT NULL REFERENCES policies(id),
  version_number INTEGER NOT NULL,
  status policy_version_status NOT NULL DEFAULT 'draft',
  effective_from TIMESTAMPTZ,
  published_by UUID REFERENCES app_users(id),
  published_at TIMESTAMPTZ,
  change_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (policy_id, version_number),
  CONSTRAINT published_version_requires_metadata CHECK (
    status <> 'published'
    OR (published_by IS NOT NULL AND published_at IS NOT NULL AND effective_from IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS controls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_version_id UUID NOT NULL REFERENCES policy_versions(id),
  control_code TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  severity severity_level NOT NULL,
  expected_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  check_logic JSONB NOT NULL DEFAULT '{}'::jsonb,
  remediation TEXT,
  rollback TEXT,
  "references" JSONB NOT NULL DEFAULT '{}'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (policy_version_id, control_code),
  CONSTRAINT controls_code_not_blank CHECK (length(trim(control_code)) > 0),
  CONSTRAINT controls_title_not_blank CHECK (length(trim(title)) > 0)
);

CREATE TABLE IF NOT EXISTS framework_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  control_id UUID NOT NULL REFERENCES controls(id),
  framework TEXT NOT NULL,
  framework_version TEXT,
  framework_control_id TEXT NOT NULL,
  mapping_strength mapping_strength NOT NULL DEFAULT 'related',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (control_id, framework, framework_version, framework_control_id)
);

CREATE TABLE IF NOT EXISTS policy_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_version_id UUID NOT NULL REFERENCES policy_versions(id),
  asset_group_id UUID NOT NULL REFERENCES asset_groups(id),
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES app_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (policy_version_id, asset_group_id)
);

CREATE TABLE IF NOT EXISTS scan_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT,
  triggered_by UUID REFERENCES app_users(id),
  trigger_type trigger_type NOT NULL,
  status scan_status NOT NULL DEFAULT 'queued',
  priority TEXT NOT NULL DEFAULT 'normal',
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS scan_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_batch_id UUID NOT NULL REFERENCES scan_batches(id),
  asset_id UUID NOT NULL REFERENCES assets(id),
  policy_version_id UUID NOT NULL REFERENCES policy_versions(id),
  worker_id TEXT,
  status scan_job_status NOT NULL DEFAULT 'queued',
  retry_count INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (scan_batch_id, asset_id, policy_version_id)
);

CREATE TABLE IF NOT EXISTS scan_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_job_id UUID NOT NULL REFERENCES scan_jobs(id),
  control_id UUID NOT NULL REFERENCES controls(id),
  result scan_result_state NOT NULL,
  expected_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  actual_value JSONB,
  evidence JSONB,
  evidence_location TEXT,
  evidence_hash TEXT,
  collection_method TEXT,
  scanner_identity TEXT,
  collected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (scan_job_id, control_id)
);

CREATE TABLE IF NOT EXISTS findings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES assets(id),
  control_id UUID NOT NULL REFERENCES controls(id),
  policy_id UUID NOT NULL REFERENCES policies(id),
  policy_version_id UUID NOT NULL REFERENCES policy_versions(id),
  latest_scan_result_id UUID REFERENCES scan_results(id),
  status finding_status NOT NULL DEFAULT 'open',
  severity severity_level NOT NULL,
  risk_score NUMERIC(10, 2) NOT NULL DEFAULT 0,
  risk_explanation JSONB NOT NULL DEFAULT '{}'::jsonb,
  first_detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ,
  owner_user_id UUID REFERENCES app_users(id),
  sla_due_at TIMESTAMPTZ,
  repeat_count INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS remediation_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_id UUID NOT NULL REFERENCES findings(id),
  assignee_user_id UUID REFERENCES app_users(id),
  status remediation_status NOT NULL DEFAULT 'open',
  due_date TIMESTAMPTZ,
  external_ticket_id TEXT,
  comments TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS exception_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_id UUID NOT NULL REFERENCES findings(id),
  requested_by UUID NOT NULL REFERENCES app_users(id),
  reason TEXT NOT NULL,
  business_justification TEXT NOT NULL,
  compensating_control TEXT NOT NULL,
  risk_owner UUID REFERENCES app_users(id),
  valid_until TIMESTAMPTZ NOT NULL,
  status exception_status NOT NULL DEFAULT 'requested',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT exception_reason_not_blank CHECK (length(trim(reason)) > 0),
  CONSTRAINT exception_business_justification_not_blank CHECK (length(trim(business_justification)) > 0),
  CONSTRAINT exception_compensating_control_not_blank CHECK (length(trim(compensating_control)) > 0)
);

CREATE TABLE IF NOT EXISTS exception_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exception_request_id UUID NOT NULL REFERENCES exception_requests(id),
  approver_user_id UUID NOT NULL REFERENCES app_users(id),
  decision approval_decision NOT NULL,
  comments TEXT,
  decided_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT exception_approval_unique_decision UNIQUE (exception_request_id, approver_user_id, decided_at)
);

CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type report_type NOT NULL,
  format report_format NOT NULL,
  generated_by UUID REFERENCES app_users(id),
  status TEXT NOT NULL DEFAULT 'queued',
  file_location TEXT,
  filter_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  generated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS report_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type report_type NOT NULL,
  format report_format NOT NULL DEFAULT 'pdf',
  cron_expression TEXT NOT NULL,
  recipients JSONB NOT NULL DEFAULT '[]'::jsonb,
  filters JSONB NOT NULL DEFAULT '{}'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES app_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES app_users(id),
  action TEXT NOT NULL,
  object_type TEXT NOT NULL,
  object_id TEXT,
  before_value JSONB,
  after_value JSONB,
  ip_address INET,
  user_agent TEXT,
  request_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT audit_action_not_blank CHECK (length(trim(action)) > 0),
  CONSTRAINT audit_object_type_not_blank CHECK (length(trim(object_type)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_asset_hostname ON assets(hostname);
CREATE INDEX IF NOT EXISTS idx_asset_ip_address ON assets(ip_address);
CREATE INDEX IF NOT EXISTS idx_asset_environment_criticality ON assets(environment, criticality);
CREATE INDEX IF NOT EXISTS idx_asset_tags ON assets USING gin(tags);
CREATE INDEX IF NOT EXISTS idx_asset_source_external_id ON assets(source, source_external_id);

CREATE INDEX IF NOT EXISTS idx_policy_versions_policy_status ON policy_versions(policy_id, status);
CREATE INDEX IF NOT EXISTS idx_controls_policy_version_enabled ON controls(policy_version_id, enabled);
CREATE INDEX IF NOT EXISTS idx_framework_mappings_framework ON framework_mappings(framework, framework_control_id);

CREATE INDEX IF NOT EXISTS idx_scan_batches_status ON scan_batches(status);
CREATE INDEX IF NOT EXISTS idx_scan_jobs_batch_status ON scan_jobs(scan_batch_id, status);
CREATE INDEX IF NOT EXISTS idx_scan_jobs_asset_policy ON scan_jobs(asset_id, policy_version_id);
CREATE INDEX IF NOT EXISTS idx_scan_results_job_result ON scan_results(scan_job_id, result);
CREATE INDEX IF NOT EXISTS idx_scan_results_control_result ON scan_results(control_id, result);

CREATE INDEX IF NOT EXISTS idx_findings_status_severity ON findings(status, severity);
CREATE INDEX IF NOT EXISTS idx_findings_asset_control ON findings(asset_id, control_id);
CREATE INDEX IF NOT EXISTS idx_findings_owner_status ON findings(owner_user_id, status);
CREATE INDEX IF NOT EXISTS idx_findings_sla_due ON findings(sla_due_at) WHERE sla_due_at IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_finding_dedup
ON findings(asset_id, control_id, policy_version_id)
WHERE status IN ('open', 'assigned', 'in_progress', 'exception_requested', 'exception_approved', 'fixed_pending_validation', 'reopened');

CREATE INDEX IF NOT EXISTS idx_exception_requests_status_valid_until ON exception_requests(status, valid_until);
CREATE INDEX IF NOT EXISTS idx_reports_type_created ON reports(type, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_actor_created ON audit_events(actor_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_object ON audit_events(object_type, object_id);
CREATE INDEX IF NOT EXISTS idx_audit_action_created ON audit_events(action, created_at);

DROP TRIGGER IF EXISTS trg_app_users_updated_at ON app_users;
CREATE TRIGGER trg_app_users_updated_at BEFORE UPDATE ON app_users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_roles_updated_at ON roles;
CREATE TRIGGER trg_roles_updated_at BEFORE UPDATE ON roles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_assets_updated_at ON assets;
CREATE TRIGGER trg_assets_updated_at BEFORE UPDATE ON assets
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_asset_groups_updated_at ON asset_groups;
CREATE TRIGGER trg_asset_groups_updated_at BEFORE UPDATE ON asset_groups
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_policies_updated_at ON policies;
CREATE TRIGGER trg_policies_updated_at BEFORE UPDATE ON policies
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_policy_versions_updated_at ON policy_versions;
CREATE TRIGGER trg_policy_versions_updated_at BEFORE UPDATE ON policy_versions
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_controls_updated_at ON controls;
CREATE TRIGGER trg_controls_updated_at BEFORE UPDATE ON controls
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_policy_mappings_updated_at ON policy_mappings;
CREATE TRIGGER trg_policy_mappings_updated_at BEFORE UPDATE ON policy_mappings
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_scan_batches_updated_at ON scan_batches;
CREATE TRIGGER trg_scan_batches_updated_at BEFORE UPDATE ON scan_batches
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_scan_jobs_updated_at ON scan_jobs;
CREATE TRIGGER trg_scan_jobs_updated_at BEFORE UPDATE ON scan_jobs
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_findings_updated_at ON findings;
CREATE TRIGGER trg_findings_updated_at BEFORE UPDATE ON findings
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_remediation_tasks_updated_at ON remediation_tasks;
CREATE TRIGGER trg_remediation_tasks_updated_at BEFORE UPDATE ON remediation_tasks
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_exception_requests_updated_at ON exception_requests;
CREATE TRIGGER trg_exception_requests_updated_at BEFORE UPDATE ON exception_requests
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_reports_updated_at ON reports;
CREATE TRIGGER trg_reports_updated_at BEFORE UPDATE ON reports
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_report_schedules_updated_at ON report_schedules;
CREATE TRIGGER trg_report_schedules_updated_at BEFORE UPDATE ON report_schedules
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
