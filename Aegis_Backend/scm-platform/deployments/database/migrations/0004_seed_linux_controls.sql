-- Seed a Linux baseline policy with fixture-compatible controls.
-- Safe to rerun (fixed UUIDs + ON CONFLICT).

INSERT INTO policies (id, name, technology_type, owner_user_id, status, description)
VALUES (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001',
  'Linux CIS Baseline MVP',
  'linux',
  '00000000-0000-0000-0000-000000000001',
  'active',
  'Seeded Linux baseline for fixture-based scanner MVP'
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    status = EXCLUDED.status,
    updated_at = now();

INSERT INTO policy_versions (
  id, policy_id, version_number, status, change_summary,
  published_by, published_at, effective_from
) VALUES (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0002',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001',
  1,
  'published',
  'Seeded Linux MVP controls',
  '00000000-0000-0000-0000-000000000001',
  now(),
  now()
)
ON CONFLICT (id) DO UPDATE
SET status = EXCLUDED.status,
    change_summary = EXCLUDED.change_summary,
    published_by = EXCLUDED.published_by,
    published_at = EXCLUDED.published_at,
    effective_from = EXCLUDED.effective_from,
    updated_at = now();

INSERT INTO controls (
  id, policy_version_id, control_code, title, description, severity,
  expected_value, check_logic, remediation, enabled
) VALUES
(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0011',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0002',
  'LINUX-SSH-01',
  'SSH PermitRootLogin disabled',
  'Root login over SSH must be disabled',
  'critical',
  '{"PermitRootLogin":"no"}'::jsonb,
  '{"plugin":"fixture-linux","rule":"ssh_permit_root_login","fixture_key":"hostname"}'::jsonb,
  'Set PermitRootLogin no in /etc/ssh/sshd_config and reload sshd',
  true
),
(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0012',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0002',
  'LINUX-SSH-02',
  'SSH PasswordAuthentication disabled',
  'Password authentication should be disabled in favor of keys',
  'high',
  '{"PasswordAuthentication":"no"}'::jsonb,
  '{"plugin":"fixture-linux","rule":"ssh_password_authentication","fixture_key":"hostname"}'::jsonb,
  'Set PasswordAuthentication no in sshd_config',
  true
),
(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0013',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0002',
  'LINUX-PASS-01',
  'Password max days <= 90',
  'Password aging must enforce rotation within 90 days',
  'medium',
  '{"PASS_MAX_DAYS":90}'::jsonb,
  '{"plugin":"fixture-linux","rule":"password_max_days","fixture_key":"hostname"}'::jsonb,
  'Set PASS_MAX_DAYS 90 in /etc/login.defs',
  true
),
(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0014',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0002',
  'LINUX-AUD-01',
  'auditd service enabled',
  'Audit daemon must be enabled and running',
  'high',
  '{"auditd":"enabled"}'::jsonb,
  '{"plugin":"fixture-linux","rule":"auditd_enabled","fixture_key":"hostname"}'::jsonb,
  'systemctl enable --now auditd',
  true
),
(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0015',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0002',
  'LINUX-FIRE-01',
  'Host firewall enabled',
  'A host firewall must be active',
  'medium',
  '{"firewall":"enabled"}'::jsonb,
  '{"plugin":"fixture-linux","rule":"firewall_enabled","fixture_key":"hostname"}'::jsonb,
  'Enable ufw or firewalld',
  true
)
ON CONFLICT (policy_version_id, control_code) DO UPDATE
SET title = EXCLUDED.title,
    description = EXCLUDED.description,
    severity = EXCLUDED.severity,
    expected_value = EXCLUDED.expected_value,
    check_logic = EXCLUDED.check_logic,
    remediation = EXCLUDED.remediation,
    enabled = EXCLUDED.enabled,
    updated_at = now();

-- Fixture demo assets (compliant + non-compliant)
INSERT INTO assets (
  id, hostname, fqdn, ip_address, technology_type, environment, criticality,
  owner_user_id, fallback_owner_user_id, status, tags, source
) VALUES
(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001',
  'linux-good-01',
  'linux-good-01.lab.local',
  '10.10.10.11',
  'linux',
  'dev',
  'medium',
  '00000000-0000-0000-0000-000000000001',
  NULL,
  'active',
  '{"fixture":"pass","pci":"false"}'::jsonb,
  'seed'
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0002',
  'linux-bad-01',
  'linux-bad-01.lab.local',
  '10.10.10.12',
  'linux',
  'prod',
  'high',
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000002',
  'active',
  '{"fixture":"fail","pci":"true"}'::jsonb,
  'seed'
)
ON CONFLICT (id) DO UPDATE
SET hostname = EXCLUDED.hostname,
    tags = EXCLUDED.tags,
    updated_at = now();
