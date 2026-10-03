/**
 * AEGIS - Security Configuration Management (SCM)
 * Core Type Definitions
 */

export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type TechnologyType =
  | 'linux_ubuntu'
  | 'linux_rhel'
  | 'windows_server'
  | 'kubernetes'
  | 'aws_account'
  | 'gcp_project'
  | 'postgres_db'
  | 'nginx_webserver'
  | 'docker_host';

export type Environment = 'production' | 'staging' | 'development';

export type AssetStatus = 'active' | 'decommissioned' | 'maintenance';

export type FindingStatus = 'open' | 'in_remediation' | 'exception' | 'closed';

export type ExceptionStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export type ScanStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export type PolicyStatus = 'active' | 'draft' | 'deprecated';

export type PolicyVersionStatus = 'draft' | 'published' | 'archived';

export interface User {
  id: string;
  username: string;
  display_name: string;
  roles: string[];
  permissions: string[];
  email?: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface MfaChallenge {
  mfa_required: boolean;
  mfa_challenge_id: string;
  message: string;
}

export interface Asset {
  id: string;
  name: string;
  hostname?: string;
  ip_address?: string;
  technology_type: string;
  environment: Environment;
  criticality: Severity;
  status: AssetStatus;
  owner_id: string;
  owner_name?: string;
  tags?: Record<string, string>;
  created_at: string;
  updated_at?: string;
  findings_count?: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    total: number;
  };
  compliance_score?: number;
}

export interface AssetCredential {
  id: string;
  asset_id: string;
  label: string;
  username: string;
  secret?: string;
  type?: string;
  created_at: string;
}

export interface AssetGroup {
  id: string;
  name: string;
  description: string;
  query?: string;
  asset_ids?: string[];
  asset_count?: number;
  created_at: string;
}

export interface Policy {
  id: string;
  name: string;
  description: string;
  technology_type: string;
  status: PolicyStatus;
  active_version_id?: string;
  active_version?: string;
  versions_count?: number;
  controls_count?: number;
  created_at: string;
}

export interface PolicyVersion {
  id: string;
  policy_id: string;
  version_number: string;
  status: PolicyVersionStatus;
  changelog?: string;
  created_at: string;
  published_at?: string;
  controls_count?: number;
}

export interface Control {
  id: string;
  policy_version_id: string;
  code: string;
  title: string;
  description: string;
  severity: Severity;
  rationale?: string;
  remediation_guidance?: string;
  audit_rule?: string;
  created_at: string;
}

export interface ScanBatch {
  id: string;
  name?: string;
  policy_version_id: string;
  policy_name?: string;
  status: ScanStatus;
  started_at?: string;
  completed_at?: string;
  created_at: string;
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  passed_checks: number;
  failed_checks: number;
  asset_group_id?: string;
  asset_ids?: string[];
}

export interface ScanJob {
  id: string;
  scan_batch_id: string;
  asset_id: string;
  asset_name?: string;
  status: ScanStatus;
  started_at?: string;
  completed_at?: string;
  error_message?: string;
  findings_count?: number;
}

export interface ScanJobResult {
  id: string;
  scan_job_id: string;
  control_id: string;
  control_code: string;
  control_title: string;
  status: 'pass' | 'fail' | 'error';
  output?: string;
  execution_time_ms?: number;
}

export interface ScanSchedule {
  id: string;
  policy_version_id: string;
  policy_name?: string;
  cron_expression: string;
  enabled: boolean;
  last_run_at?: string;
  next_run_at?: string;
  created_at: string;
}

export interface Finding {
  id: string;
  asset_id: string;
  asset_name?: string;
  control_id: string;
  control_code?: string;
  control_title?: string;
  policy_version_id?: string;
  policy_name?: string;
  severity: Severity;
  status: FindingStatus;
  owner_user_id?: string;
  owner_name?: string;
  first_detected_at: string;
  last_detected_at: string;
  ticket_ref?: string;
  evidence?: string;
  remediation_notes?: string;
}

export interface FindingComment {
  id: string;
  finding_id: string;
  user_id: string;
  user_display_name: string;
  body: string;
  created_at: string;
}

export interface ExceptionRequest {
  id: string;
  finding_id: string;
  finding_title?: string;
  asset_id: string;
  asset_name?: string;
  reason: string;
  risk_assessment?: string;
  requested_by_id: string;
  requested_by_name: string;
  approved_by_id?: string;
  approved_by_name?: string;
  status: ExceptionStatus;
  valid_until: string;
  created_at: string;
  reviewed_at?: string;
}

export interface Report {
  id: string;
  title: string;
  type: 'executive_summary' | 'compliance_posture' | 'asset_inventory' | 'findings_remediation';
  format: 'csv' | 'pdf' | 'json';
  status: 'generating' | 'completed' | 'failed';
  file_size?: string;
  download_url?: string;
  created_at: string;
  generated_by?: string;
}

export interface ReportSchedule {
  id: string;
  report_type: string;
  format: 'csv' | 'pdf' | 'json';
  frequency: string;
  recipients: string[];
  created_at: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor_username: string;
  actor_display_name?: string;
  action: string;
  resource_type: string;
  resource_id?: string;
  details?: Record<string, any>;
  ip_address?: string;
}

export interface DashboardData {
  compliance_score: number;
  compliance_score_trend: number;
  total_assets: number;
  active_policies: number;
  open_findings_count: number;
  pending_exceptions_count: number;
  severity_distribution: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  compliance_trend: Array<{
    date: string;
    score: number;
    passed: number;
    failed: number;
  }>;
  scans_summary: {
    total_runs_30d: number;
    success_rate: number;
    active_schedules: number;
  };
  top_failing_controls: Array<{
    control_code: string;
    title: string;
    severity: Severity;
    fail_count: number;
    impacted_assets: number;
  }>;
  environment_breakdown: Array<{
    environment: string;
    compliant_assets: number;
    total_assets: number;
    score: number;
  }>;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
}

export interface ApiResponse<T> {
  data: T;
  pagination?: Pagination;
  meta?: {
    request_id: string;
    timestamp: string;
  };
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: any[];
  };
  meta?: {
    request_id: string;
  };
}

/* ==========================================================================
   ARCON SCM ENTERPRISE EXTENSIONS
   ========================================================================== */

export interface RemediationArtifacts {
  control_code: string;
  title: string;
  technology_type: string;
  remediation_command: string;
  rollback_command: string;
  bash_script: string | null;
  powershell_script: string | null;
  ansible_playbook: string;
}

export interface RemediationResult {
  success: boolean;
  dry_run?: boolean;
  control_code: string;
  message: string;
  artifacts?: RemediationArtifacts;
  execution_log: string;
  duration_ms: number;
}

export interface DriftSummary {
  total_monitored_assets: number;
  drifted_assets_count: number;
  compliant_assets_count: number;
  critical_drift_assets_count: number;
  system_drift_percentage: number;
  compliance_rate: number;
  drift_velocity_per_week: number;
}

export interface DriftedAsset {
  id: string;
  hostname: string;
  environment: string;
  criticality: string;
  technology_type: string;
  open_findings_count: number;
  critical_findings_count: number;
  high_findings_count: number;
  exception_count: number;
  drift_status: 'CRITICAL_DRIFT' | 'DRIFTED' | 'IN_BASELINE';
}

export interface SystemDriftResponse {
  summary: DriftSummary;
  top_drifted_assets: DriftedAsset[];
  top_drifted_controls: Array<{
    control_code: string;
    title: string;
    severity: string;
    drifted_instances: number;
  }>;
  drift_history: Array<{
    date: string;
    drifted_assets: number;
    drift_score: number;
  }>;
}

export interface AssetDriftResponse {
  asset: {
    id: string;
    hostname: string;
    ip_address: string;
    environment: string;
    criticality: string;
    technology_type: string;
    status: string;
  };
  drift_posture: {
    is_drifted: boolean;
    drift_score: number;
    open_drift_count: number;
    approved_exceptions_count: number;
    last_assessed_at: string;
  };
  drifted_controls: Array<{
    finding_id: string;
    control_code: string;
    title: string;
    severity: string;
    expected_value: any;
    actual_value: any;
    evidence: any;
    detected_at: string;
    remediation_command: string;
    rollback_command: string;
  }>;
}

export interface ComplianceFrameworkControl {
  control_id: string;
  framework_control_id: string;
  mapping_strength: string;
  control_code: string;
  title: string;
  severity: string;
  policy_name: string;
  status: 'compliant' | 'non_compliant';
}

export interface ComplianceFramework {
  name: string;
  version: string;
  total_controls: number;
  passed_controls: number;
  failed_controls: number;
  critical_failures: number;
  high_failures: number;
  compliance_percentage: number;
  controls: ComplianceFrameworkControl[];
}

export interface ComplianceMatrixResponse {
  timestamp: string;
  frameworks: ComplianceFramework[];
}

export interface RemediationPlan {
  id: string;
  title: string;
  description?: string;
  asset_id: string;
  finding_ids: string[];
  status: 'DRAFT' | 'APPROVAL_PENDING' | 'APPROVED' | 'PREFLIGHT_CAPTURED' | 'EXECUTING' | 'VERIFYING' | 'RESOLVED' | 'FAILED' | 'ROLLING_BACK' | 'ROLLED_BACK' | 'CANCELLED';
  strategy: 'ANSIBLE' | 'BASH' | 'POWERSHELL';
  playbook_content: string;
  inverse_rollback_script?: string;
  preflight_snapshot_hash?: string;
  requires_approval: boolean;
  min_signatures_required: number;
  signatures_count: number;
  canary_percentage?: number;
  canary_status?: string;
  verification_status?: string;
  rollback_triggered_at?: string;
  rollback_reason?: string;
  created_at: string;
  updated_at: string;
}

export interface RemediationApproval {
  id: string;
  plan_id: string;
  approver_id: string;
  role: string;
  decision: 'APPROVED' | 'REJECTED';
  signature_hash: string;
  comment?: string;
  created_at: string;
}

export interface RemediationFreezeWindow {
  id: string;
  name: string;
  reason: string;
  start_time: string;
  end_time: string;
  is_active: boolean;
  created_by: string;
  created_at: string;
}

export interface MeshNode {
  id: string;
  service: string;
  version: string;
  spiffeId: string;
  tlsMode: 'STRICT_MTLS' | 'PERMISSIVE';
  cipherSuite: string;
  certExpiry: string;
  status: 'HEALTHY' | 'DEGRADED' | 'DOWN';
  activeConnections: number;
  circuitBreakerTripped: boolean;
}

export interface MeshLink {
  source: string;
  target: string;
  protocol: 'gRPC' | 'HTTP/2' | 'AMQP';
  mtlsEncrypted: boolean;
  latencyMs: number;
  errorRatePct: number;
}

export interface MeshTopologyResponse {
  nodes: MeshNode[];
  links: MeshLink[];
  caRoot: {
    issuer: string;
    validUntil: string;
    keyAlgorithm: string;
  };
}

export interface TraceSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  serviceName: string;
  name: string;
  startTime: number;
  durationMs: number;
  statusCode: 'OK' | 'ERROR';
  attributes: Record<string, any>;
}

export interface TraceSummary {
  traceId: string;
  rootService: string;
  operation: string;
  startTime: string;
  totalDurationMs: number;
  spansCount: number;
  hasErrors: boolean;
}

export interface EcosystemIntegrationStatus {
  jira: {
    status: 'CONNECTED' | 'DISCONNECTED';
    syncedTicketsCount: number;
    pendingSlaCount: number;
  };
  servicenow: {
    status: 'CONNECTED' | 'DISCONNECTED';
    activeChgRequests: number;
  };
  pagerduty: {
    status: 'ONLINE';
    activeIncidents: number;
  };
  scim: {
    status: 'ACTIVE';
    provisionedUsersCount: number;
  };
}

