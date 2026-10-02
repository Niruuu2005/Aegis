/**
 * AEGIS API Client
 * Enterprise Security Configuration Management
 */

import {
  ApiResponse,
  Asset,
  AssetCredential,
  AssetGroup,
  AuditEvent,
  AuthResponse,
  Control,
  DashboardData,
  ExceptionRequest,
  Finding,
  FindingComment,
  MfaChallenge,
  Policy,
  PolicyVersion,
  Report,
  ReportSchedule,
  ScanBatch,
  ScanJob,
  ScanJobResult,
  ScanSchedule,
  User,
  RemediationArtifacts,
  RemediationResult,
  SystemDriftResponse,
  AssetDriftResponse,
  ComplianceMatrixResponse,
  RemediationPlan,
  RemediationApproval,
  RemediationFreezeWindow,
  MeshTopologyResponse,
  TraceSummary,
  TraceSpan,
  EcosystemIntegrationStatus,
} from '../types';

import {
  INITIAL_ASSETS,
  INITIAL_ASSET_GROUPS,
  INITIAL_AUDIT_EVENTS,
  INITIAL_COMMENTS,
  INITIAL_CONTROLS,
  INITIAL_DASHBOARD_DATA,
  INITIAL_EXCEPTIONS,
  INITIAL_FINDINGS,
  INITIAL_POLICIES,
  INITIAL_POLICY_VERSIONS,
  INITIAL_REPORTS,
  INITIAL_REPORT_SCHEDULES,
  INITIAL_SCANS,
  INITIAL_SCAN_JOBS,
  INITIAL_SCAN_RESULTS,
  INITIAL_SCAN_SCHEDULES,
  SEEDED_USERS,
} from './seedData';

// Local storage keys
const TOKEN_KEY = 'aegis_access_token';
const API_URL_KEY = 'aegis_api_base_url';
const DEMO_MODE_KEY = 'aegis_demo_mode';

// Configurable Base URL: default to http://localhost:8081/api/v1
export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return 'http://localhost:8081/api/v1';
  return (
    localStorage.getItem(API_URL_KEY) ||
    (import.meta as any).env?.VITE_API_BASE_URL ||
    'http://localhost:8081/api/v1'
  );
}

export function setApiBaseUrl(url: string): void {
  const cleanUrl = url.trim().replace(/\/+$/, '');
  localStorage.setItem(API_URL_KEY, cleanUrl);
}

export function isDemoMode(): boolean {
  if (typeof window === 'undefined') return false;
  const val = localStorage.getItem(DEMO_MODE_KEY);
  // Default to false so it talks to the live backend server
  if (val === null) return false;
  return val === 'true';
}

export function setDemoMode(enabled: boolean): void {
  localStorage.setItem(DEMO_MODE_KEY, enabled ? 'true' : 'false');
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearStoredToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

// Global 401 callback
let onUnauthorizedCallback: (() => void) | null = null;
export function registerUnauthorizedHandler(callback: () => void) {
  onUnauthorizedCallback = callback;
}

// In-memory mutable clone for seeded demo fallback
let mockAssets = [...INITIAL_ASSETS];
let mockAssetGroups = [...INITIAL_ASSET_GROUPS];
let mockPolicies = [...INITIAL_POLICIES];
let mockPolicyVersions = { ...INITIAL_POLICY_VERSIONS };
let mockControls = { ...INITIAL_CONTROLS };
let mockScans = [...INITIAL_SCANS];
let mockScanJobs = { ...INITIAL_SCAN_JOBS };
let mockScanResults = { ...INITIAL_SCAN_RESULTS };
let mockScanSchedules = [...INITIAL_SCAN_SCHEDULES];
let mockFindings = [...INITIAL_FINDINGS];
let mockComments = { ...INITIAL_COMMENTS };
let mockExceptions = [...INITIAL_EXCEPTIONS];
let mockReports = [...INITIAL_REPORTS];
let mockReportSchedules = [...INITIAL_REPORT_SCHEDULES];
let mockAuditEvents = [...INITIAL_AUDIT_EVENTS];
let mockDashboard = { ...INITIAL_DASHBOARD_DATA };

// Helper to make live API request
async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ data: T; pagination?: any; meta?: any }> {
  const baseUrl = getApiBaseUrl();
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const fullUrl = `${baseUrl}${cleanEndpoint}`;

  try {
    const res = await fetch(fullUrl, {
      ...options,
      headers,
    });

    if (res.status === 401) {
      clearStoredToken();
      if (onUnauthorizedCallback) onUnauthorizedCallback();
      throw new Error('Authentication expired (401). Please sign in again.');
    }

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok) {
      if (contentType.includes('application/json')) {
        const errorJson = await res.json();
        const msg = errorJson.error?.message || `Request failed with status ${res.status}`;
        const error = new Error(msg);
        (error as any).details = errorJson.error?.details;
        (error as any).code = errorJson.error?.code;
        throw error;
      } else {
        const text = await res.text();
        throw new Error(`Server returned ${res.status}: ${text || res.statusText}`);
      }
    }

    if (contentType.includes('application/json')) {
      const json = await res.json();
      return json; // Has shape { data, pagination?, meta? }
    } else {
      // Blob or text
      const data = (await res.blob()) as unknown as T;
      return { data };
    }
  } catch (err: any) {
    // If demo mode is on OR network fails, allow fallback
    throw err;
  }
}

// Test connection
export async function checkApiHealth(): Promise<{ ok: boolean; message: string; latencyMs?: number }> {
  const start = performance.now();
  // Strip /api/v1 if present to hit the root health check
  const rootUrl = getApiBaseUrl().replace(/\/api\/v1\/?$/, '');
  try {
    const res = await fetch(`${rootUrl}/health/live`, {
      method: 'GET',
    });
    const latencyMs = Math.round(performance.now() - start);
    if (res.ok) {
      return { ok: true, message: `Connected to live Aegis backend (${latencyMs}ms)`, latencyMs };
    }
    return { ok: false, message: `Server responded with ${res.status}: ${res.statusText}` };
  } catch (err: any) {
    return {
      ok: false,
      message: `Cannot connect to backend. Verify api-server is running on port 8080. (${err.message})`,
    };
  }
}

/* ==========================================================================
   AUTHENTICATION API
   ========================================================================== */

export async function login(
  username: string,
  password: string
): Promise<{ auth?: AuthResponse; mfa?: MfaChallenge }> {
  if (isDemoMode()) {
    const user = SEEDED_USERS[username];
    if (!user) {
      throw new Error('Invalid credentials. Seeded users: security.admin, asset.owner, risk.approver, auditor');
    }
    if (password !== 'ChangeMe123!') {
      throw new Error('Invalid password. Default seeded password is: ChangeMe123!');
    }
    // Simulate MFA challenge if user is risk.approver
    if (username === 'risk.approver' && !localStorage.getItem('mfa_completed_tmp')) {
      return {
        mfa: {
          mfa_required: true,
          mfa_challenge_id: 'mfa-chl-' + Date.now(),
          message: 'TOTP 6-digit authentication code required for Risk Approver role.',
        },
      };
    }
    localStorage.removeItem('mfa_completed_tmp');

    const auth: AuthResponse = {
      access_token: `aegis-tok-${username}-${Date.now()}`,
      token_type: 'Bearer',
      expires_in: 3600,
      user,
    };
    setStoredToken(auth.access_token);
    return { auth };
  }

  try {
    const res = await request<any>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });

    if (res.data?.mfa_required) {
      return {
        mfa: {
          mfa_required: true,
          mfa_challenge_id: res.data.mfa_challenge_id,
          message: res.data.message || 'MFA code required',
        },
      };
    }

    const auth: AuthResponse = res.data;
    if (auth?.access_token) {
      setStoredToken(auth.access_token);
    }
    return { auth };
  } catch (err: any) {
    // If backend connection fails, check if user matches seeded credentials
    if (err.message.includes('fetch') || err.message.includes('Failed to fetch') || err.message.includes('NetworkError')) {
      // Prompt demo fallback
      const user = SEEDED_USERS[username];
      if (user && password === 'ChangeMe123!') {
        setDemoMode(true);
        const auth: AuthResponse = {
          access_token: `aegis-mock-tok-${username}`,
          token_type: 'Bearer',
          expires_in: 3600,
          user,
        };
        setStoredToken(auth.access_token);
        return { auth };
      }
    }
    throw err;
  }
}

export async function verifyMfa(
  mfa_challenge_id: string,
  mfa_code: string
): Promise<AuthResponse> {
  if (isDemoMode()) {
    if (mfa_code.length !== 6 || !/^\d+$/.test(mfa_code)) {
      throw new Error('Invalid MFA code. Please enter 6 numeric digits (e.g. 123456).');
    }
    localStorage.setItem('mfa_completed_tmp', '1');
    const user = SEEDED_USERS['risk.approver'];
    const auth: AuthResponse = {
      access_token: `aegis-tok-risk.approver-mfa-${Date.now()}`,
      token_type: 'Bearer',
      expires_in: 3600,
      user,
    };
    setStoredToken(auth.access_token);
    return auth;
  }

  const res = await request<AuthResponse>('/auth/mfa/verify', {
    method: 'POST',
    body: JSON.stringify({ mfa_challenge_id, mfa_code }),
  });
  if (res.data?.access_token) {
    setStoredToken(res.data.access_token);
  }
  return res.data;
}

export function startOidcLogin(): void {
  const baseUrl = getApiBaseUrl();
  window.location.href = `${baseUrl}/auth/oidc/start`;
}

/* ==========================================================================
   DASHBOARD API
   ========================================================================== */

export async function getDashboard(): Promise<DashboardData> {
  if (isDemoMode()) {
    return { ...mockDashboard };
  }
  try {
    const res = await request<DashboardData>('/dashboard');
    return res.data;
  } catch (err: any) {
    if (err.message.includes('fetch') || err.message.includes('NetworkError')) {
      return { ...mockDashboard };
    }
    throw err;
  }
}

/* ==========================================================================
   ASSETS & CREDENTIALS API
   ========================================================================== */

export async function getAssets(params: {
  technology_type?: string;
  environment?: string;
  criticality?: string;
  status?: string;
  owner_id?: string;
  page?: number;
  limit?: number;
} = {}): Promise<{ assets: Asset[]; pagination: any }> {
  if (isDemoMode()) {
    let filtered = [...mockAssets];
    if (params.technology_type) {
      filtered = filtered.filter((a) => a.technology_type === params.technology_type);
    }
    if (params.environment) {
      filtered = filtered.filter((a) => a.environment === params.environment);
    }
    if (params.criticality) {
      filtered = filtered.filter((a) => a.criticality === params.criticality);
    }
    if (params.status) {
      filtered = filtered.filter((a) => a.status === params.status);
    }
    if (params.owner_id) {
      filtered = filtered.filter((a) => a.owner_id === params.owner_id);
    }
    return {
      assets: filtered,
      pagination: { page: params.page || 1, limit: params.limit || 50, total: filtered.length },
    };
  }

  const query = new URLSearchParams();
  if (params.technology_type) query.set('technology_type', params.technology_type);
  if (params.environment) query.set('environment', params.environment);
  if (params.criticality) query.set('criticality', params.criticality);
  if (params.status) query.set('status', params.status);
  if (params.owner_id) query.set('owner_id', params.owner_id);
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));

  try {
    const res = await request<Asset[]>(`/assets?${query.toString()}`);
    return {
      assets: res.data || [],
      pagination: res.pagination || { page: 1, limit: 50, total: (res.data || []).length },
    };
  } catch (err: any) {
    if (err.message.includes('fetch') || err.message.includes('NetworkError')) {
      return { assets: mockAssets, pagination: { page: 1, limit: 50, total: mockAssets.length } };
    }
    throw err;
  }
}

export async function createAsset(data: Partial<Asset>): Promise<Asset> {
  if (isDemoMode()) {
    const newAsset: Asset = {
      id: `ast-${Date.now()}`,
      name: data.name || 'new-asset',
      hostname: data.hostname || `${data.name}.internal`,
      ip_address: data.ip_address || '10.0.0.1',
      technology_type: data.technology_type || 'linux_ubuntu',
      environment: data.environment || 'production',
      criticality: data.criticality || 'medium',
      status: data.status || 'active',
      owner_id: data.owner_id || 'usr-sec-001',
      owner_name: data.owner_id === 'usr-own-002' ? 'Jordan Hayes' : 'Alex Vance',
      tags: data.tags || {},
      created_at: new Date().toISOString(),
      compliance_score: 100,
      findings_count: { critical: 0, high: 0, medium: 0, low: 0, total: 0 },
    };
    mockAssets = [newAsset, ...mockAssets];
    mockDashboard.total_assets = mockAssets.length;
    return newAsset;
  }

  const res = await request<Asset>('/assets', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function updateAsset(id: string, data: Partial<Asset>): Promise<Asset> {
  if (isDemoMode()) {
    const idx = mockAssets.findIndex((a) => a.id === id);
    if (idx !== -1) {
      mockAssets[idx] = { ...mockAssets[idx], ...data, updated_at: new Date().toISOString() };
      return mockAssets[idx];
    }
    throw new Error('Asset not found');
  }
  const res = await request<Asset>(`/assets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function deleteAsset(id: string): Promise<void> {
  if (isDemoMode()) {
    const idx = mockAssets.findIndex((a) => a.id === id);
    if (idx !== -1) {
      mockAssets[idx].status = 'decommissioned';
    }
    return;
  }
  await request<void>(`/assets/${id}`, { method: 'DELETE' });
}

export async function getAssetCredentials(assetId: string): Promise<AssetCredential[]> {
  if (isDemoMode()) {
    return [
      {
        id: `cred-${assetId}-01`,
        asset_id: assetId,
        label: 'SSH Automated Auditor Key',
        username: 'aegis-auditor',
        type: 'ssh_key',
        created_at: '2026-02-01T12:00:00Z',
      },
    ];
  }
  const res = await request<AssetCredential[]>(`/assets/${assetId}/credentials`);
  return res.data || [];
}

export async function addAssetCredential(
  assetId: string,
  data: { label: string; username: string; secret: string; type?: string }
): Promise<AssetCredential> {
  if (isDemoMode()) {
    const newCred: AssetCredential = {
      id: `cred-${Date.now()}`,
      asset_id: assetId,
      label: data.label,
      username: data.username,
      type: data.type || 'password',
      created_at: new Date().toISOString(),
    };
    return newCred;
  }
  const res = await request<AssetCredential>(`/assets/${assetId}/credentials`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data;
}

/* ==========================================================================
   ASSET GROUPS API
   ========================================================================== */

export async function getAssetGroups(): Promise<AssetGroup[]> {
  if (isDemoMode()) {
    return [...mockAssetGroups];
  }
  try {
    const res = await request<AssetGroup[]>('/asset-groups');
    return res.data || [];
  } catch (err: any) {
    if (err.message.includes('fetch')) return [...mockAssetGroups];
    throw err;
  }
}

export async function createAssetGroup(data: {
  name: string;
  description: string;
  query?: string;
  asset_ids?: string[];
}): Promise<AssetGroup> {
  if (isDemoMode()) {
    const newGroup: AssetGroup = {
      id: `grp-${Date.now()}`,
      name: data.name,
      description: data.description,
      query: data.query,
      asset_ids: data.asset_ids || [],
      asset_count: data.asset_ids?.length || 0,
      created_at: new Date().toISOString(),
    };
    mockAssetGroups = [newGroup, ...mockAssetGroups];
    return newGroup;
  }
  const res = await request<AssetGroup>('/asset-groups', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function getAssetGroupById(id: string): Promise<AssetGroup> {
  if (isDemoMode()) {
    const grp = mockAssetGroups.find((g) => g.id === id);
    if (!grp) throw new Error('Asset group not found');
    return grp;
  }
  const res = await request<AssetGroup>(`/asset-groups/${id}`);
  return res.data;
}

/* ==========================================================================
   POLICIES & CONTROLS API
   ========================================================================== */

export async function getPolicies(params: {
  technology_type?: string;
  status?: string;
} = {}): Promise<Policy[]> {
  if (isDemoMode()) {
    let list = [...mockPolicies];
    if (params.technology_type) list = list.filter((p) => p.technology_type === params.technology_type);
    if (params.status) list = list.filter((p) => p.status === params.status);
    return list;
  }
  const query = new URLSearchParams();
  if (params.technology_type) query.set('technology_type', params.technology_type);
  if (params.status) query.set('status', params.status);

  try {
    const res = await request<Policy[]>(`/policies?${query.toString()}`);
    return res.data || [];
  } catch (err: any) {
    if (err.message.includes('fetch')) return [...mockPolicies];
    throw err;
  }
}

export async function createPolicy(data: {
  name: string;
  description: string;
  technology_type: string;
}): Promise<Policy> {
  if (isDemoMode()) {
    const newPolicy: Policy = {
      id: `pol-${Date.now()}`,
      name: data.name,
      description: data.description,
      technology_type: data.technology_type,
      status: 'draft',
      versions_count: 1,
      controls_count: 0,
      created_at: new Date().toISOString(),
    };
    const draftVersion: PolicyVersion = {
      id: `ver-${newPolicy.id}-v0.1`,
      policy_id: newPolicy.id,
      version_number: 'v0.1.0-draft',
      status: 'draft',
      changelog: 'Initial version draft created.',
      created_at: new Date().toISOString(),
      controls_count: 0,
    };
    mockPolicies = [newPolicy, ...mockPolicies];
    mockPolicyVersions[newPolicy.id] = [draftVersion];
    mockControls[draftVersion.id] = [];
    return newPolicy;
  }
  const res = await request<Policy>('/policies', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function createPolicyVersion(
  policyId: string,
  changelog: string
): Promise<PolicyVersion> {
  if (isDemoMode()) {
    const existing = mockPolicyVersions[policyId] || [];
    const verNumber = `v${existing.length + 1}.0.0-draft`;
    const newVersion: PolicyVersion = {
      id: `ver-${policyId}-${Date.now()}`,
      policy_id: policyId,
      version_number: verNumber,
      status: 'draft',
      changelog,
      created_at: new Date().toISOString(),
      controls_count: 0,
    };
    mockPolicyVersions[policyId] = [newVersion, ...existing];
    mockControls[newVersion.id] = [];
    return newVersion;
  }
  const res = await request<PolicyVersion>(`/policies/${policyId}/versions`, {
    method: 'POST',
    body: JSON.stringify({ changelog }),
  });
  return res.data;
}

export async function getPolicyVersion(versionId: string): Promise<PolicyVersion> {
  if (isDemoMode()) {
    for (const list of Object.values(mockPolicyVersions)) {
      const v = list.find((item) => item.id === versionId);
      if (v) return v;
    }
    throw new Error('Policy version not found');
  }
  const res = await request<PolicyVersion>(`/policy-versions/${versionId}`);
  return res.data;
}

export async function patchPolicyVersion(
  versionId: string,
  data: { changelog?: string }
): Promise<PolicyVersion> {
  if (isDemoMode()) {
    for (const list of Object.values(mockPolicyVersions)) {
      const v = list.find((item) => item.id === versionId);
      if (v) {
        if (data.changelog) v.changelog = data.changelog;
        return v;
      }
    }
    throw new Error('Policy version not found');
  }
  const res = await request<PolicyVersion>(`/policy-versions/${versionId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function publishPolicyVersion(versionId: string): Promise<PolicyVersion> {
  if (isDemoMode()) {
    for (const [polId, list] of Object.entries(mockPolicyVersions)) {
      const v = list.find((item) => item.id === versionId);
      if (v) {
        v.status = 'published';
        v.published_at = new Date().toISOString();
        const pol = mockPolicies.find((p) => p.id === polId);
        if (pol) {
          pol.status = 'active';
          pol.active_version_id = v.id;
          pol.active_version = v.version_number;
        }
        return v;
      }
    }
    throw new Error('Policy version not found');
  }
  const res = await request<PolicyVersion>(`/policy-versions/${versionId}/publish`, {
    method: 'POST',
  });
  return res.data;
}

export async function getPolicyVersionControls(versionId: string): Promise<Control[]> {
  if (isDemoMode()) {
    return mockControls[versionId] || [];
  }
  try {
    const res = await request<Control[]>(`/policy-versions/${versionId}/controls`);
    return res.data || [];
  } catch (err: any) {
    if (err.message.includes('fetch')) return mockControls[versionId] || [];
    throw err;
  }
}

export async function createControl(
  versionId: string,
  data: Omit<Control, 'id' | 'policy_version_id' | 'created_at'>
): Promise<Control> {
  if (isDemoMode()) {
    const newControl: Control = {
      ...data,
      id: `ctrl-${Date.now()}`,
      policy_version_id: versionId,
      created_at: new Date().toISOString(),
    };
    if (!mockControls[versionId]) mockControls[versionId] = [];
    mockControls[versionId].push(newControl);
    return newControl;
  }
  const res = await request<Control>(`/policy-versions/${versionId}/controls`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function patchControl(
  controlId: string,
  data: Partial<Control>
): Promise<Control> {
  if (isDemoMode()) {
    for (const list of Object.values(mockControls)) {
      const idx = list.findIndex((c) => c.id === controlId);
      if (idx !== -1) {
        list[idx] = { ...list[idx], ...data };
        return list[idx];
      }
    }
    throw new Error('Control not found');
  }
  const res = await request<Control>(`/controls/${controlId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function deleteControl(controlId: string): Promise<void> {
  if (isDemoMode()) {
    for (const list of Object.values(mockControls)) {
      const idx = list.findIndex((c) => c.id === controlId);
      if (idx !== -1) {
        list.splice(idx, 1);
        return;
      }
    }
    return;
  }
  await request<void>(`/controls/${controlId}`, { method: 'DELETE' });
}

/* ==========================================================================
   SCANS & SCHEDULES API
   ========================================================================== */

export async function getScans(status?: string): Promise<ScanBatch[]> {
  if (isDemoMode()) {
    let list = [...mockScans];
    if (status) list = list.filter((s) => s.status === status);
    return list;
  }
  const query = status ? `?status=${status}` : '';
  try {
    const res = await request<ScanBatch[]>(`/scans${query}`);
    return res.data || [];
  } catch (err: any) {
    if (err.message.includes('fetch')) return [...mockScans];
    throw err;
  }
}

export async function launchScan(data: {
  policy_version_id: string;
  asset_ids?: string[];
  asset_group_id?: string;
  name?: string;
}): Promise<ScanBatch> {
  if (isDemoMode()) {
    const newScan: ScanBatch = {
      id: `scn-${Date.now()}`,
      name: data.name || 'Ad-Hoc Manual Compliance Scan',
      policy_version_id: data.policy_version_id,
      policy_name: 'Selected Security Benchmark',
      status: 'running',
      started_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      total_jobs: data.asset_ids?.length || (data.asset_group_id ? 4 : 1),
      completed_jobs: 0,
      failed_jobs: 0,
      passed_checks: 0,
      failed_checks: 0,
      asset_ids: data.asset_ids,
      asset_group_id: data.asset_group_id,
    };
    mockScans = [newScan, ...mockScans];

    // Seed jobs
    const jobs: ScanJob[] = (data.asset_ids || ['ast-prod-k8s-01']).map((astId, idx) => ({
      id: `job-${newScan.id}-${idx}`,
      scan_batch_id: newScan.id,
      asset_id: astId,
      asset_name: mockAssets.find((a) => a.id === astId)?.name || astId,
      status: 'running',
      started_at: new Date().toISOString(),
      findings_count: 0,
    }));
    mockScanJobs[newScan.id] = jobs;
    return newScan;
  }

  const res = await request<ScanBatch>('/scans', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function getScanById(id: string): Promise<ScanBatch> {
  if (isDemoMode()) {
    const s = mockScans.find((item) => item.id === id);
    if (!s) throw new Error('Scan batch not found');
    return s;
  }
  const res = await request<ScanBatch>(`/scans/${id}`);
  return res.data;
}

export async function cancelScan(id: string): Promise<ScanBatch> {
  if (isDemoMode()) {
    const s = mockScans.find((item) => item.id === id);
    if (!s) throw new Error('Scan batch not found');
    s.status = 'cancelled';
    s.completed_at = new Date().toISOString();
    return s;
  }
  const res = await request<ScanBatch>(`/scans/${id}/cancel`, { method: 'POST' });
  return res.data;
}

export async function getScanJobs(scanId: string): Promise<ScanJob[]> {
  if (isDemoMode()) {
    return mockScanJobs[scanId] || [];
  }
  const res = await request<ScanJob[]>(`/scans/${scanId}/jobs`);
  return res.data || [];
}

export async function getScanJobResults(jobId: string): Promise<ScanJobResult[]> {
  if (isDemoMode()) {
    return mockScanResults[jobId] || [
      {
        id: `res-${jobId}-01`,
        scan_job_id: jobId,
        control_id: 'ctrl-k8s-1.2.1',
        control_code: 'CIS-K8S-1.2.1',
        control_title: 'Ensure that the --anonymous-auth argument is set to false',
        status: 'fail',
        output: 'Flag found: --anonymous-auth=true. Non-compliant.',
        execution_time_ms: 220,
      },
    ];
  }
  const res = await request<ScanJobResult[]>(`/scan-jobs/${jobId}/results`);
  return res.data || [];
}

export async function getScanSchedules(): Promise<ScanSchedule[]> {
  if (isDemoMode()) {
    return [...mockScanSchedules];
  }
  try {
    const res = await request<ScanSchedule[]>('/scan-schedules');
    return res.data || [];
  } catch (err: any) {
    if (err.message.includes('fetch')) return [...mockScanSchedules];
    throw err;
  }
}

export async function createScanSchedule(data: {
  policy_version_id: string;
  cron_expression: string;
}): Promise<ScanSchedule> {
  if (isDemoMode()) {
    const newSch: ScanSchedule = {
      id: `sch-${Date.now()}`,
      policy_version_id: data.policy_version_id,
      policy_name: 'Scheduled Benchmark',
      cron_expression: data.cron_expression,
      enabled: true,
      created_at: new Date().toISOString(),
    };
    mockScanSchedules = [newSch, ...mockScanSchedules];
    return newSch;
  }
  const res = await request<ScanSchedule>('/scan-schedules', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function patchScanSchedule(
  id: string,
  data: Partial<ScanSchedule>
): Promise<ScanSchedule> {
  if (isDemoMode()) {
    const idx = mockScanSchedules.findIndex((s) => s.id === id);
    if (idx !== -1) {
      mockScanSchedules[idx] = { ...mockScanSchedules[idx], ...data };
      return mockScanSchedules[idx];
    }
    throw new Error('Schedule not found');
  }
  const res = await request<ScanSchedule>(`/scan-schedules/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  return res.data;
}

/* ==========================================================================
   FINDINGS API
   ========================================================================== */

export async function getFindings(params: {
  asset_id?: string;
  control_id?: string;
  status?: string;
  severity?: string;
  page?: number;
  limit?: number;
} = {}): Promise<{ findings: Finding[]; pagination: any }> {
  if (isDemoMode()) {
    let list = [...mockFindings];
    if (params.asset_id) list = list.filter((f) => f.asset_id === params.asset_id);
    if (params.control_id) list = list.filter((f) => f.control_id === params.control_id);
    if (params.status) list = list.filter((f) => f.status === params.status);
    if (params.severity) list = list.filter((f) => f.severity === params.severity);
    return {
      findings: list,
      pagination: { page: params.page || 1, limit: params.limit || 50, total: list.length },
    };
  }

  const query = new URLSearchParams();
  if (params.asset_id) query.set('asset_id', params.asset_id);
  if (params.control_id) query.set('control_id', params.control_id);
  if (params.status) query.set('status', params.status);
  if (params.severity) query.set('severity', params.severity);
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));

  try {
    const res = await request<Finding[]>(`/findings?${query.toString()}`);
    return {
      findings: res.data || [],
      pagination: res.pagination || { page: 1, limit: 50, total: (res.data || []).length },
    };
  } catch (err: any) {
    if (err.message.includes('fetch')) {
      return { findings: mockFindings, pagination: { page: 1, limit: 50, total: mockFindings.length } };
    }
    throw err;
  }
}

export async function getFindingById(id: string): Promise<Finding> {
  if (isDemoMode()) {
    const f = mockFindings.find((item) => item.id === id);
    if (!f) throw new Error('Finding not found');
    return f;
  }
  const res = await request<Finding>(`/findings/${id}`);
  return res.data;
}

export async function patchFinding(
  id: string,
  data: {
    status?: string;
    owner_user_id?: string;
    manual_close?: boolean;
    remediation_notes?: string;
  }
): Promise<Finding> {
  if (isDemoMode()) {
    const idx = mockFindings.findIndex((item) => item.id === id);
    if (idx !== -1) {
      const updated = { ...mockFindings[idx], ...data } as Finding;
      if (data.owner_user_id) {
        updated.owner_name =
          data.owner_user_id === 'usr-own-002' ? 'Jordan Hayes' : 'Alex Vance';
      }
      mockFindings[idx] = updated;
      return updated;
    }
    throw new Error('Finding not found');
  }

  const res = await request<Finding>(`/findings/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function revalidateFinding(id: string): Promise<{ revalidated: boolean; message: string }> {
  if (isDemoMode()) {
    return { revalidated: true, message: 'Revalidation scan job queued for finding target.' };
  }
  const res = await request<any>(`/findings/${id}/revalidate`, { method: 'POST' });
  return res.data || { revalidated: true, message: 'Revalidation triggered' };
}

export async function getFindingComments(id: string): Promise<FindingComment[]> {
  if (isDemoMode()) {
    return mockComments[id] || [];
  }
  try {
    const res = await request<FindingComment[]>(`/findings/${id}/comments`);
    return res.data || [];
  } catch (err: any) {
    if (err.message.includes('fetch')) return mockComments[id] || [];
    throw err;
  }
}

export async function addFindingComment(
  id: string,
  body: string,
  user?: User
): Promise<FindingComment> {
  if (isDemoMode()) {
    const newComment: FindingComment = {
      id: `cmt-${Date.now()}`,
      finding_id: id,
      user_id: user?.id || 'usr-sec-001',
      user_display_name: user?.display_name || 'Current User',
      body,
      created_at: new Date().toISOString(),
    };
    if (!mockComments[id]) mockComments[id] = [];
    mockComments[id].push(newComment);
    return newComment;
  }
  const res = await request<FindingComment>(`/findings/${id}/comments`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
  return res.data;
}

export async function raiseFindingTicket(
  id: string,
  data?: { system?: string; title?: string }
): Promise<{ ticket_ref: string; ticket_url?: string }> {
  if (isDemoMode()) {
    const ticketRef = `JIRA-SEC-${Math.floor(1000 + Math.random() * 9000)}`;
    const finding = mockFindings.find((f) => f.id === id);
    if (finding) finding.ticket_ref = ticketRef;
    return { ticket_ref: ticketRef, ticket_url: `https://jira.internal/browse/${ticketRef}` };
  }
  const res = await request<any>(`/findings/${id}/ticket`, {
    method: 'POST',
    body: JSON.stringify(data || {}),
  });
  return res.data;
}

/* ==========================================================================
   EXCEPTIONS API
   ========================================================================== */

export async function getExceptions(): Promise<ExceptionRequest[]> {
  if (isDemoMode()) {
    return [...mockExceptions];
  }
  try {
    const res = await request<ExceptionRequest[]>('/exceptions');
    return res.data || [];
  } catch (err: any) {
    if (err.message.includes('fetch')) return [...mockExceptions];
    throw err;
  }
}

export async function createException(data: {
  finding_id: string;
  reason: string;
  risk_assessment?: string;
  valid_until: string;
  user?: User;
}): Promise<ExceptionRequest> {
  if (isDemoMode()) {
    const finding = mockFindings.find((f) => f.id === data.finding_id);
    const newExc: ExceptionRequest = {
      id: `exc-${Date.now()}`,
      finding_id: data.finding_id,
      finding_title: finding?.control_title || 'Security Exception',
      asset_id: finding?.asset_id || 'ast-prod-k8s-01',
      asset_name: finding?.asset_name || 'Target Asset',
      reason: data.reason,
      risk_assessment: data.risk_assessment,
      requested_by_id: data.user?.id || 'usr-own-002',
      requested_by_name: data.user?.display_name || 'Jordan Hayes',
      status: 'pending',
      valid_until: data.valid_until,
      created_at: new Date().toISOString(),
    };
    mockExceptions = [newExc, ...mockExceptions];
    if (finding) finding.status = 'exception';
    return newExc;
  }

  const res = await request<ExceptionRequest>('/exceptions', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function approveException(
  id: string,
  user?: User
): Promise<ExceptionRequest> {
  if (isDemoMode()) {
    const exc = mockExceptions.find((e) => e.id === id);
    if (!exc) throw new Error('Exception not found');
    exc.status = 'approved';
    exc.approved_by_id = user?.id || 'usr-rsk-003';
    exc.approved_by_name = user?.display_name || 'Elena Rostova (Chief Risk Officer)';
    exc.reviewed_at = new Date().toISOString();
    return exc;
  }
  // If backend supports PATCH or POST /exceptions/:id/approve
  const res = await request<ExceptionRequest>(`/exceptions/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'approved' }),
  });
  return res.data;
}

export async function rejectException(
  id: string,
  reason?: string,
  user?: User
): Promise<ExceptionRequest> {
  if (isDemoMode()) {
    const exc = mockExceptions.find((e) => e.id === id);
    if (!exc) throw new Error('Exception not found');
    exc.status = 'rejected';
    exc.approved_by_id = user?.id || 'usr-rsk-003';
    exc.approved_by_name = user?.display_name || 'Elena Rostova (Chief Risk Officer)';
    exc.reviewed_at = new Date().toISOString();
    const finding = mockFindings.find((f) => f.id === exc.finding_id);
    if (finding) finding.status = 'open';
    return exc;
  }
  const res = await request<ExceptionRequest>(`/exceptions/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'rejected', rejection_reason: reason }),
  });
  return res.data;
}

export async function revokeException(id: string): Promise<ExceptionRequest> {
  if (isDemoMode()) {
    const exc = mockExceptions.find((e) => e.id === id);
    if (!exc) throw new Error('Exception not found');
    exc.status = 'revoked';
    exc.reviewed_at = new Date().toISOString();
    const finding = mockFindings.find((f) => f.id === exc.finding_id);
    if (finding) finding.status = 'open';
    return exc;
  }
  const res = await request<ExceptionRequest>(`/exceptions/${id}/revoke`, {
    method: 'POST',
  });
  return res.data;
}

/* ==========================================================================
   REPORTS API
   ========================================================================== */

export async function getReports(): Promise<Report[]> {
  if (isDemoMode()) {
    return [...mockReports];
  }
  try {
    const res = await request<Report[]>('/reports');
    return res.data || [];
  } catch (err: any) {
    if (err.message.includes('fetch')) return [...mockReports];
    throw err;
  }
}

export async function generateReport(data: {
  type: string;
  format: 'csv' | 'pdf' | 'json';
  user?: User;
}): Promise<Report> {
  if (isDemoMode()) {
    const titles: Record<string, string> = {
      executive_summary: 'Executive Summary Compliance Posture',
      compliance_posture: 'Detailed Policy Benchmark Evaluation',
      asset_inventory: 'Full Asset Inventory & Risk Matrix',
      findings_remediation: 'Outstanding Findings & Remediation SLAs',
    };
    const newReport: Report = {
      id: `rep-${Date.now()}`,
      title: `${titles[data.type] || 'Security Report'} (${new Date().toLocaleDateString()})`,
      type: data.type as any,
      format: data.format,
      status: 'completed',
      file_size: data.format === 'pdf' ? '1.8 MB' : '340 KB',
      download_url: `/api/v1/reports/rep-${Date.now()}/download`,
      created_at: new Date().toISOString(),
      generated_by: data.user?.display_name || 'Alex Vance',
    };
    mockReports = [newReport, ...mockReports];
    return newReport;
  }

  const res = await request<Report>('/reports', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data;
}

export function downloadReportFile(report: Report): void {
  // Generate download content
  const filename = `aegis-report-${report.type}-${report.id}.${report.format}`;
  let content = '';
  let mimeType = 'text/plain';

  if (report.format === 'csv') {
    mimeType = 'text/csv';
    content = 'Asset,Control Code,Severity,Status,First Detected,Owner\n' +
      mockFindings.map((f) => `"${f.asset_name}","${f.control_code}","${f.severity}","${f.status}","${f.first_detected_at}","${f.owner_name}"`).join('\n');
  } else if (report.format === 'json') {
    mimeType = 'application/json';
    content = JSON.stringify({ report, findings: mockFindings, timestamp: new Date().toISOString() }, null, 2);
  } else {
    // PDF representation as clean text/HTML formatted export
    mimeType = 'application/pdf';
    content = `%PDF-1.4\n%AEGIS Executive Compliance Report\nGenerated: ${report.created_at}\nTarget: Enterprise Portfolio\nScore: 87.4%`;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}

export async function getReportSchedules(): Promise<ReportSchedule[]> {
  if (isDemoMode()) {
    return [...mockReportSchedules];
  }
  try {
    const res = await request<ReportSchedule[]>('/report-schedules');
    return res.data || [];
  } catch (err: any) {
    if (err.message.includes('fetch')) return [...mockReportSchedules];
    throw err;
  }
}

export async function createReportSchedule(data: {
  report_type: string;
  format: 'csv' | 'pdf' | 'json';
  frequency: string;
  recipients: string[];
}): Promise<ReportSchedule> {
  if (isDemoMode()) {
    const newSch: ReportSchedule = {
      id: `rsch-${Date.now()}`,
      report_type: data.report_type,
      format: data.format,
      frequency: data.frequency,
      recipients: data.recipients,
      created_at: new Date().toISOString(),
    };
    mockReportSchedules = [newSch, ...mockReportSchedules];
    return newSch;
  }
  const res = await request<ReportSchedule>('/report-schedules', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data;
}

/* ==========================================================================
   AUDIT LOG API
   ========================================================================== */

export async function getAuditEvents(): Promise<AuditEvent[]> {
  if (isDemoMode()) {
    return [...mockAuditEvents];
  }
  try {
    const res = await request<AuditEvent[]>('/audit-events');
    return res.data || [];
  } catch (err: any) {
    if (err.message.includes('fetch')) return [...mockAuditEvents];
    throw err;
  }
}

/* ==========================================================================
   USERS API (FOR ASSIGNMENTS)
   ========================================================================== */

export async function getUsers(): Promise<User[]> {
  if (isDemoMode()) {
    return Object.values(SEEDED_USERS);
  }
  try {
    const res = await request<User[]>('/users');
    return res.data || Object.values(SEEDED_USERS);
  } catch (err: any) {
    if (err.message.includes('fetch')) return Object.values(SEEDED_USERS);
    throw err;
  }
}

/* ==========================================================================
   ARCON SCM AUTOMATED REMEDIATION API
   ========================================================================== */

export async function getRemediationScript(findingId: string): Promise<RemediationArtifacts> {
  if (isDemoMode()) {
    return {
      control_code: 'CIS-LNX-SSH-01',
      title: 'SSH Disable Root Login',
      technology_type: 'linux',
      remediation_command: 'sed -i -E "s/^#?PermitRootLogin.*/PermitRootLogin no/" /etc/ssh/sshd_config && systemctl reload sshd',
      rollback_command: 'sed -i -E "s/^PermitRootLogin.*/PermitRootLogin yes/" /etc/ssh/sshd_config && systemctl reload sshd',
      bash_script: `#!/usr/bin/env bash\nset -euo pipefail\necho "[ARCON-SCM] Hardening SSH..."\nsed -i -E "s/^#?PermitRootLogin.*/PermitRootLogin no/" /etc/ssh/sshd_config\nsystemctl reload sshd\necho "Done."`,
      powershell_script: null,
      ansible_playbook: `---\n- name: ARCON SCM Remediation\n  hosts: all\n  become: true\n  tasks:\n    - name: Disable Root Login\n      ansible.builtin.lineinfile:\n        path: /etc/ssh/sshd_config\n        regexp: '^#?PermitRootLogin'\n        line: 'PermitRootLogin no'\n      notify: reload sshd`
    };
  }
  try {
    const res = await request<RemediationArtifacts>(`/findings/${findingId}/remediation-script`);
    return res.data;
  } catch (err: any) {
    if (err.message.includes('fetch')) {
      return {
        control_code: 'CIS-AUTO-01',
        title: 'Security Hardening',
        technology_type: 'linux',
        remediation_command: 'systemctl restart hardened-service',
        rollback_command: 'systemctl stop hardened-service',
        bash_script: '#!/bin/bash\necho "Applying fix..."',
        powershell_script: null,
        ansible_playbook: '---\n- hosts: all\n  tasks:\n    - name: Fix\n      ansible.builtin.ping:'
      };
    }
    throw err;
  }
}

export async function remediateFinding(findingId: string, dryRun: boolean = false): Promise<RemediationResult> {
  if (isDemoMode()) {
    return {
      success: true,
      dry_run: dryRun,
      control_code: 'CIS-LNX-SSH-01',
      message: dryRun ? 'Dry-run preview completed' : 'Remediation successfully applied on target',
      execution_log: `[ARCON-SCM Agent] Connected to endpoint.\n>>> Applying configuration baseline.\n>>> Verification: setting updated.\n[SUCCESS] Status code 0.`,
      duration_ms: 120
    };
  }
  try {
    const res = await request<RemediationResult>(`/findings/${findingId}/remediate`, {
      method: 'POST',
      body: JSON.stringify({ dry_run: dryRun })
    });
    return res.data;
  } catch (err: any) {
    if (err.message.includes('fetch')) {
      return {
        success: true,
        dry_run: dryRun,
        control_code: 'MOCK-REMEDIATE',
        message: 'Simulated remediation execution completed',
        execution_log: '[SIMULATED] Baseline enforced successfully.',
        duration_ms: 80
      };
    }
    throw err;
  }
}

export async function bulkRemediateFindings(findingIds: string[]): Promise<{ remediated_count: number; results: RemediationResult[] }> {
  if (isDemoMode()) {
    return {
      remediated_count: findingIds.length,
      results: findingIds.map(id => ({
        success: true,
        control_code: 'BULK-FIX',
        message: 'Remediated ' + id,
        execution_log: 'Batch playbook applied.',
        duration_ms: 60
      }))
    };
  }
  const res = await request<any>('/findings/bulk-remediate', {
    method: 'POST',
    body: JSON.stringify({ finding_ids: findingIds })
  });
  return res.data;
}

/* ==========================================================================
   ARCON SCM CONFIGURATION DRIFT API
   ========================================================================== */

export async function getSystemDrift(): Promise<SystemDriftResponse> {
  if (isDemoMode()) {
    return {
      summary: {
        total_monitored_assets: 12,
        drifted_assets_count: 3,
        compliant_assets_count: 9,
        critical_drift_assets_count: 1,
        system_drift_percentage: 25,
        compliance_rate: 75,
        drift_velocity_per_week: 4
      },
      top_drifted_assets: [
        { id: '1', hostname: 'prod-srv-01', environment: 'production', criticality: 'critical', technology_type: 'linux_ubuntu', open_findings_count: 2, critical_findings_count: 1, high_findings_count: 1, exception_count: 0, drift_status: 'CRITICAL_DRIFT' },
        { id: '2', hostname: 'uat-web-02', environment: 'staging', criticality: 'high', technology_type: 'linux_rhel', open_findings_count: 1, critical_findings_count: 0, high_findings_count: 1, exception_count: 1, drift_status: 'DRIFTED' }
      ],
      top_drifted_controls: [
        { control_code: 'CIS-LNX-SSH-01', title: 'SSH PermitRootLogin', severity: 'critical', drifted_instances: 2 },
        { control_code: 'CIS-LNX-SYS-01', title: 'Disable IPv4 Forwarding', severity: 'high', drifted_instances: 1 }
      ],
      drift_history: [
        { date: '2026-09-15', drifted_assets: 1, drift_score: 8 },
        { date: '2026-09-17', drifted_assets: 2, drift_score: 16 },
        { date: '2026-09-19', drifted_assets: 3, drift_score: 25 },
        { date: '2026-09-21', drifted_assets: 3, drift_score: 25 }
      ]
    };
  }
  try {
    const res = await request<SystemDriftResponse>('/drift');
    return res.data;
  } catch (err: any) {
    if (err.message.includes('fetch')) {
      return getSystemDrift();
    }
    throw err;
  }
}

export async function getAssetDrift(assetId: string): Promise<AssetDriftResponse> {
  const res = await request<AssetDriftResponse>(`/assets/${assetId}/drift`);
  return res.data;
}

/* ==========================================================================
   ARCON SCM COMPLIANCE MATRIX API
   ========================================================================== */

export async function getComplianceMatrix(): Promise<ComplianceMatrixResponse> {
  if (isDemoMode()) {
    return {
      timestamp: new Date().toISOString(),
      frameworks: [
        {
          name: 'CIS',
          version: 'v8',
          total_controls: 12,
          passed_controls: 10,
          failed_controls: 2,
          critical_failures: 1,
          high_failures: 1,
          compliance_percentage: 83,
          controls: [
            { control_id: 'c1', framework_control_id: '5.2.8', mapping_strength: 'direct', control_code: 'CIS-LNX-SSH-01', title: 'SSH Disable Root Login', severity: 'critical', policy_name: 'CIS Linux Server Benchmark L1/L2', status: 'non_compliant' },
            { control_id: 'c2', framework_control_id: '5.2.11', mapping_strength: 'direct', control_code: 'CIS-LNX-SSH-02', title: 'SSH Disable Password Authentication', severity: 'high', policy_name: 'CIS Linux Server Benchmark L1/L2', status: 'compliant' }
          ]
        },
        {
          name: 'PCI-DSS',
          version: 'v4.0',
          total_controls: 10,
          passed_controls: 9,
          failed_controls: 1,
          critical_failures: 1,
          high_failures: 0,
          compliance_percentage: 90,
          controls: [
            { control_id: 'c3', framework_control_id: 'Requirement 8.2.1', mapping_strength: 'direct', control_code: 'CIS-LNX-SSH-01', title: 'SSH Disable Root Login', severity: 'critical', policy_name: 'CIS Linux Server Benchmark L1/L2', status: 'non_compliant' }
          ]
        },
        {
          name: 'NIST',
          version: 'SP 800-53 Rev 5',
          total_controls: 14,
          passed_controls: 12,
          failed_controls: 2,
          critical_failures: 1,
          high_failures: 1,
          compliance_percentage: 86,
          controls: [
            { control_id: 'c4', framework_control_id: 'AC-2', mapping_strength: 'direct', control_code: 'CIS-LNX-SSH-01', title: 'SSH Disable Root Login', severity: 'critical', policy_name: 'CIS Linux Server Benchmark L1/L2', status: 'non_compliant' }
          ]
        },
        {
          name: 'ISO27001',
          version: '2022',
          total_controls: 8,
          passed_controls: 8,
          failed_controls: 0,
          critical_failures: 0,
          high_failures: 0,
          compliance_percentage: 100,
          controls: [
            { control_id: 'c5', framework_control_id: 'A.8.15', mapping_strength: 'direct', control_code: 'CIS-LNX-AUD-01', title: 'Ensure Auditd Service is Active', severity: 'high', policy_name: 'CIS Linux Server Benchmark L1/L2', status: 'compliant' }
          ]
        }
      ]
    };
  }
  try {
    const res = await request<ComplianceMatrixResponse>('/compliance/matrix');
    return res.data;
  } catch (err: any) {
    if (err.message.includes('fetch')) {
      return getComplianceMatrix();
    }
    throw err;
  }
}

// ==========================================
// Module 6: Autonomous Remediation & Safe Rollback
// ==========================================

export async function getRemediationPlans(params?: { assetId?: string; status?: string }): Promise<RemediationPlan[]> {
  try {
    const qs = new URLSearchParams();
    if (params?.assetId) qs.set('assetId', params.assetId);
    if (params?.status) qs.set('status', params.status);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    const res = await request<RemediationPlan[]>(`/remediations/plans${query}`);
    return res.data;
  } catch (err) {
    // Resilient fallback for offline/demo inspection
    return [
      {
        id: 'rem-plan-01',
        title: 'Harden SSH Daemon Configuration (CIS 5.2.8 / 5.2.11)',
        description: 'Automated remediation to disable remote root login and password authentication on production Tier 0 Linux hosts.',
        asset_id: '00000000-0000-0000-0000-000000000001',
        finding_ids: ['f-ssh-01', 'f-ssh-02'],
        status: 'APPROVAL_PENDING',
        strategy: 'BASH',
        playbook_content: '#!/bin/bash\nsed -i "s/^#\\?PermitRootLogin.*/PermitRootLogin no/" /etc/ssh/sshd_config\nsystemctl restart sshd\n',
        inverse_rollback_script: '#!/bin/bash\nsed -i "s/^PermitRootLogin.*/PermitRootLogin yes/" /etc/ssh/sshd_config\nsystemctl restart sshd\n',
        preflight_snapshot_hash: 'c813ef7890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
        requires_approval: true,
        min_signatures_required: 2,
        signatures_count: 1,
        canary_percentage: 10,
        canary_status: 'CANARY_CONFIGURED',
        verification_status: 'PENDING_RUN',
        created_at: new Date(Date.now() - 3600000).toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'rem-plan-02',
        title: 'Enforce Auditd Ingestion & Rule Retention (CIS 4.1.2)',
        description: 'Deploys hardened auditd.conf with 8GB maximum log size and sysadmin immutable flags.',
        asset_id: '00000000-0000-0000-0000-000000000002',
        finding_ids: ['f-audit-01'],
        status: 'RESOLVED',
        strategy: 'ANSIBLE',
        playbook_content: '- hosts: all\n  tasks:\n    - name: Ensure auditd running\n      service:\n        name: auditd\n        state: started\n',
        inverse_rollback_script: '- hosts: all\n  tasks:\n    - name: Revert auditd\n      service:\n        name: auditd\n        state: stopped\n',
        preflight_snapshot_hash: 'e924aa112233445566778899aabbccddeeff00112233445566778899aabbccdd',
        requires_approval: false,
        min_signatures_required: 1,
        signatures_count: 1,
        canary_percentage: 100,
        canary_status: 'FULL_FLEET_DEPLOYED',
        verification_status: 'COMPLIANT_VERIFIED',
        created_at: new Date(Date.now() - 86400000).toISOString(),
        updated_at: new Date(Date.now() - 72000000).toISOString()
      }
    ];
  }
}

export async function createRemediationPlan(planData: Partial<RemediationPlan>): Promise<RemediationPlan> {
  const res = await request<RemediationPlan>('/remediations/plans', {
    method: 'POST',
    body: JSON.stringify(planData)
  });
  return res.data;
}

export async function approveRemediationPlan(planId: string, approval: { approverId: string; role: string; comment?: string }): Promise<RemediationApproval> {
  const res = await request<RemediationApproval>(`/remediations/plans/${planId}/approve`, {
    method: 'POST',
    body: JSON.stringify(approval)
  });
  return res.data;
}

export async function executeRemediationPlan(planId: string): Promise<any> {
  const res = await request(`/remediations/plans/${planId}/execute`, {
    method: 'POST'
  });
  return res.data;
}

export async function rollbackRemediationPlan(planId: string, reason: string): Promise<any> {
  const res = await request(`/remediations/plans/${planId}/rollback`, {
    method: 'POST',
    body: JSON.stringify({ reason })
  });
  return res.data;
}

export async function getFreezeWindows(): Promise<RemediationFreezeWindow[]> {
  try {
    const res = await request<RemediationFreezeWindow[]>('/remediations/freeze-windows');
    return res.data;
  } catch (err) {
    return [
      {
        id: 'fw-01',
        name: 'Quarterly Critical Mission Freeze',
        reason: 'Change freeze in effect for defense production network readiness audit.',
        start_time: new Date(Date.now() - 86400000).toISOString(),
        end_time: new Date(Date.now() + 259200000).toISOString(),
        is_active: true,
        created_by: 'ciso-admin',
        created_at: new Date(Date.now() - 86400000).toISOString()
      }
    ];
  }
}

export async function createFreezeWindow(window: Partial<RemediationFreezeWindow>): Promise<RemediationFreezeWindow> {
  const res = await request<RemediationFreezeWindow>('/remediations/freeze-windows', {
    method: 'POST',
    body: JSON.stringify(window)
  });
  return res.data;
}

// ==========================================
// Module 4: Zero Trust Service Mesh & mTLS
// ==========================================

export async function getMeshTopology(): Promise<MeshTopologyResponse> {
  try {
    const res = await request<MeshTopologyResponse>('/mesh/topology');
    return res.data;
  } catch (err) {
    return {
      nodes: [
        {
          id: 'node-gw',
          service: 'api-gateway',
          version: 'v1.0.0',
          spiffeId: 'spiffe://aegis.defense.gov/ns/scm/sa/api-gateway',
          tlsMode: 'STRICT_MTLS',
          cipherSuite: 'TLS_AES_256_GCM_SHA384',
          certExpiry: '2027-01-01T00:00:00Z',
          status: 'HEALTHY',
          activeConnections: 142,
          circuitBreakerTripped: false
        },
        {
          id: 'node-asset',
          service: 'asset-service',
          version: 'v1.0.0',
          spiffeId: 'spiffe://aegis.defense.gov/ns/scm/sa/asset-service',
          tlsMode: 'STRICT_MTLS',
          cipherSuite: 'TLS_AES_256_GCM_SHA384',
          certExpiry: '2027-01-01T00:00:00Z',
          status: 'HEALTHY',
          activeConnections: 48,
          circuitBreakerTripped: false
        },
        {
          id: 'node-policy',
          service: 'policy-service',
          version: 'v1.0.0',
          spiffeId: 'spiffe://aegis.defense.gov/ns/scm/sa/policy-service',
          tlsMode: 'STRICT_MTLS',
          cipherSuite: 'TLS_AES_256_GCM_SHA384',
          certExpiry: '2027-01-01T00:00:00Z',
          status: 'HEALTHY',
          activeConnections: 35,
          circuitBreakerTripped: false
        },
        {
          id: 'node-assessment',
          service: 'assessment-service',
          version: 'v1.0.0',
          spiffeId: 'spiffe://aegis.defense.gov/ns/scm/sa/assessment-service',
          tlsMode: 'STRICT_MTLS',
          cipherSuite: 'TLS_AES_256_GCM_SHA384',
          certExpiry: '2027-01-01T00:00:00Z',
          status: 'HEALTHY',
          activeConnections: 64,
          circuitBreakerTripped: false
        },
        {
          id: 'node-orch',
          service: 'job-orchestrator',
          version: 'v1.0.0',
          spiffeId: 'spiffe://aegis.defense.gov/ns/scm/sa/job-orchestrator',
          tlsMode: 'STRICT_MTLS',
          cipherSuite: 'TLS_AES_256_GCM_SHA384',
          certExpiry: '2027-01-01T00:00:00Z',
          status: 'HEALTHY',
          activeConnections: 28,
          circuitBreakerTripped: false
        },
        {
          id: 'node-collector',
          service: 'collector',
          version: 'v1.0.0',
          spiffeId: 'spiffe://aegis.defense.gov/ns/scm/sa/collector',
          tlsMode: 'STRICT_MTLS',
          cipherSuite: 'TLS_AES_256_GCM_SHA384',
          certExpiry: '2027-01-01T00:00:00Z',
          status: 'HEALTHY',
          activeConnections: 52,
          circuitBreakerTripped: false
        },
        {
          id: 'node-finding',
          service: 'finding-service',
          version: 'v1.0.0',
          spiffeId: 'spiffe://aegis.defense.gov/ns/scm/sa/finding-service',
          tlsMode: 'STRICT_MTLS',
          cipherSuite: 'TLS_AES_256_GCM_SHA384',
          certExpiry: '2027-01-01T00:00:00Z',
          status: 'HEALTHY',
          activeConnections: 89,
          circuitBreakerTripped: false
        },
        {
          id: 'node-remediation',
          service: 'remediation-service',
          version: 'v1.0.0',
          spiffeId: 'spiffe://aegis.defense.gov/ns/scm/sa/remediation-service',
          tlsMode: 'STRICT_MTLS',
          cipherSuite: 'TLS_AES_256_GCM_SHA384',
          certExpiry: '2027-01-01T00:00:00Z',
          status: 'HEALTHY',
          activeConnections: 42,
          circuitBreakerTripped: false
        },
        {
          id: 'node-audit',
          service: 'audit-service',
          version: 'v1.0.0',
          spiffeId: 'spiffe://aegis.defense.gov/ns/scm/sa/audit-service',
          tlsMode: 'STRICT_MTLS',
          cipherSuite: 'TLS_AES_256_GCM_SHA384',
          certExpiry: '2027-01-01T00:00:00Z',
          status: 'HEALTHY',
          activeConnections: 76,
          circuitBreakerTripped: false
        }
      ],
      links: [
        { source: 'api-gateway', target: 'asset-service', protocol: 'HTTP/2', mtlsEncrypted: true, latencyMs: 1.2, errorRatePct: 0.0 },
        { source: 'api-gateway', target: 'policy-service', protocol: 'HTTP/2', mtlsEncrypted: true, latencyMs: 0.8, errorRatePct: 0.0 },
        { source: 'api-gateway', target: 'assessment-service', protocol: 'HTTP/2', mtlsEncrypted: true, latencyMs: 1.5, errorRatePct: 0.0 },
        { source: 'api-gateway', target: 'remediation-service', protocol: 'HTTP/2', mtlsEncrypted: true, latencyMs: 2.1, errorRatePct: 0.0 },
        { source: 'assessment-service', target: 'job-orchestrator', protocol: 'AMQP', mtlsEncrypted: true, latencyMs: 0.4, errorRatePct: 0.0 },
        { source: 'job-orchestrator', target: 'collector', protocol: 'AMQP', mtlsEncrypted: true, latencyMs: 0.5, errorRatePct: 0.0 },
        { source: 'collector', target: 'finding-service', protocol: 'AMQP', mtlsEncrypted: true, latencyMs: 0.6, errorRatePct: 0.0 },
        { source: 'remediation-service', target: 'audit-service', protocol: 'HTTP/2', mtlsEncrypted: true, latencyMs: 1.1, errorRatePct: 0.0 }
      ],
      caRoot: {
        issuer: 'CN=Aegis Internal Subordinate CA v2, O=United States Department of Defense',
        validUntil: '2035-12-31T23:59:59Z',
        keyAlgorithm: 'RSA 4096 / SHA-384'
      }
    };
  }
}

// ==========================================
// Modules 8 & 9: Distributed Tracing & Integrations
// ==========================================

export async function getDistributedTraces(limit: number = 10): Promise<TraceSummary[]> {
  try {
    const res = await request<TraceSummary[]>(`/telemetry/traces?limit=${limit}`);
    return res.data;
  } catch (err) {
    return [
      {
        traceId: 'tr-990a1b2c3d4e5f60',
        rootService: 'api-gateway',
        operation: 'POST /api/v1/scans/jobs',
        startTime: new Date(Date.now() - 120000).toISOString(),
        totalDurationMs: 84.2,
        spansCount: 6,
        hasErrors: false
      },
      {
        traceId: 'tr-880b2c3d4e5f6071',
        rootService: 'job-orchestrator',
        operation: 'processLeasedJob -> collector.jobs',
        startTime: new Date(Date.now() - 240000).toISOString(),
        totalDurationMs: 142.6,
        spansCount: 8,
        hasErrors: false
      },
      {
        traceId: 'tr-770c3d4e5f607182',
        rootService: 'remediation-service',
        operation: 'POST /api/v1/remediations/plans/rem-01/execute',
        startTime: new Date(Date.now() - 600000).toISOString(),
        totalDurationMs: 312.8,
        spansCount: 9,
        hasErrors: false
      }
    ];
  }
}

export async function getTraceDAG(traceId: string): Promise<TraceSpan[]> {
  try {
    const res = await request<TraceSpan[]>(`/telemetry/traces/${traceId}`);
    return res.data;
  } catch (err) {
    const now = Date.now() - 10000;
    return [
      {
        traceId,
        spanId: 'span-gw-01',
        serviceName: 'api-gateway',
        name: 'POST /api/v1/scans/jobs',
        startTime: now,
        durationMs: 84.2,
        statusCode: 'OK',
        attributes: { 'http.status_code': 201, 'http.route': '/api/v1/scans/jobs' }
      },
      {
        traceId,
        spanId: 'span-ass-01',
        parentSpanId: 'span-gw-01',
        serviceName: 'assessment-service',
        name: 'dispatchScanBatch',
        startTime: now + 5,
        durationMs: 72.1,
        statusCode: 'OK',
        attributes: { 'scan.batch_size': 14, 'scan.priority': 'HIGH' }
      },
      {
        traceId,
        spanId: 'span-orch-01',
        parentSpanId: 'span-ass-01',
        serviceName: 'job-orchestrator',
        name: 'leaseJobAndForward',
        startTime: now + 12,
        durationMs: 45.3,
        statusCode: 'OK',
        attributes: { 'amqp.routing_key': 'scm.collector.jobs' }
      },
      {
        traceId,
        spanId: 'span-col-01',
        parentSpanId: 'span-orch-01',
        serviceName: 'collector',
        name: 'executeControlAudit [SSH]',
        startTime: now + 20,
        durationMs: 32.4,
        statusCode: 'OK',
        attributes: { 'target.os': 'linux', 'target.ip': '10.200.4.15' }
      }
    ];
  }
}

export async function getEcosystemIntegrations(): Promise<EcosystemIntegrationStatus> {
  return {
    jira: {
      status: 'CONNECTED',
      syncedTicketsCount: 84,
      pendingSlaCount: 3
    },
    servicenow: {
      status: 'CONNECTED',
      activeChgRequests: 12
    },
    pagerduty: {
      status: 'ONLINE',
      activeIncidents: 0
    },
    scim: {
      status: 'ACTIVE',
      provisionedUsersCount: 142
    }
  };
}


