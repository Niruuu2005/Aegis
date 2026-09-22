-- P1 honesty: worker heartbeats, integration job queue, live-scan policy seeds

CREATE TABLE IF NOT EXISTS worker_heartbeats (
  worker_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'worker',
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS integration_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'queued',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  worker_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_integration_jobs_queue
  ON integration_jobs (status, created_at)
  WHERE status = 'queued';

-- Live Linux policy (ssh-linux plugin)
INSERT INTO policies (id, name, technology_type, owner_user_id, status, description)
VALUES (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0100',
  'Linux Live SSH Lab',
  'linux',
  '00000000-0000-0000-0000-000000000001',
  'active',
  'Published policy using ssh-linux plugin for SCANNER_MODE=live'
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name, description = EXCLUDED.description, status = EXCLUDED.status, updated_at = now();

INSERT INTO policy_versions (
  id, policy_id, version_number, status, change_summary,
  published_by, published_at, effective_from
) VALUES (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0101',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0100',
  1,
  'published',
  'Live SSH controls',
  '00000000-0000-0000-0000-000000000001',
  now(),
  now()
)
ON CONFLICT (id) DO UPDATE
SET status = EXCLUDED.status, change_summary = EXCLUDED.change_summary, updated_at = now();

INSERT INTO controls (
  id, policy_version_id, control_code, title, description, severity,
  expected_value, check_logic, remediation, enabled
) VALUES
(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0111',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0101',
  'LIVE-SSH-01',
  'SSH PermitRootLogin disabled (live)',
  'Live SSH check',
  'critical',
  '{"PermitRootLogin":"no"}'::jsonb,
  '{"plugin":"ssh-linux","rule":"ssh_permit_root_login"}'::jsonb,
  'Set PermitRootLogin no',
  true
)
ON CONFLICT (policy_version_id, control_code) DO UPDATE
SET check_logic = EXCLUDED.check_logic,
    expected_value = EXCLUDED.expected_value,
    enabled = EXCLUDED.enabled,
    updated_at = now();

-- Live Windows policy (winrm-windows plugin)
INSERT INTO policies (id, name, technology_type, owner_user_id, status, description)
VALUES (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0200',
  'Windows Live WinRM Lab',
  'windows',
  '00000000-0000-0000-0000-000000000001',
  'active',
  'Published policy using winrm-windows plugin for SCANNER_MODE=live'
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name, description = EXCLUDED.description, status = EXCLUDED.status, updated_at = now();

INSERT INTO policy_versions (
  id, policy_id, version_number, status, change_summary,
  published_by, published_at, effective_from
) VALUES (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0201',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0200',
  1,
  'published',
  'Live WinRM controls',
  '00000000-0000-0000-0000-000000000001',
  now(),
  now()
)
ON CONFLICT (id) DO UPDATE
SET status = EXCLUDED.status, change_summary = EXCLUDED.change_summary, updated_at = now();

INSERT INTO controls (
  id, policy_version_id, control_code, title, description, severity,
  expected_value, check_logic, remediation, enabled
) VALUES
(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0211',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0201',
  'LIVE-WIN-01',
  'RDP NLA enabled (live)',
  'Live WinRM check',
  'high',
  '{"UserAuthentication":1}'::jsonb,
  '{"plugin":"winrm-windows","rule":"win_rdp_nla"}'::jsonb,
  'Enable NLA on RDP',
  true
)
ON CONFLICT (policy_version_id, control_code) DO UPDATE
SET check_logic = EXCLUDED.check_logic,
    expected_value = EXCLUDED.expected_value,
    enabled = EXCLUDED.enabled,
    updated_at = now();
