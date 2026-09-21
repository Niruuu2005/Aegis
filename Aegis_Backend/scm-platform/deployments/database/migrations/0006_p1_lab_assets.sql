-- P1 seed: live-capable lab assets + vault file key notes (optional for SCANNER_MODE=live)
INSERT INTO assets (
  id, hostname, fqdn, ip_address, technology_type, environment, criticality,
  owner_user_id, fallback_owner_user_id, status, tags, source, source_external_id
) VALUES
(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0010',
  'lab-linux-01',
  'lab-linux-01.lab.local',
  '10.10.20.11',
  'linux',
  'dev',
  'high',
  '00000000-0000-0000-0000-000000000003',
  NULL,
  'active',
  '{"ssh_port":"22","scan":"live"}'::jsonb,
  'lab',
  'lab-linux-01'
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0011',
  'lab-win-01',
  'lab-win-01.lab.local',
  '10.10.20.12',
  'windows',
  'dev',
  'high',
  '00000000-0000-0000-0000-000000000003',
  NULL,
  'active',
  '{"ssh_port":"22","scan":"live"}'::jsonb,
  'lab',
  'lab-win-01'
)
ON CONFLICT (id) DO UPDATE
SET tags = EXCLUDED.tags,
    source_external_id = EXCLUDED.source_external_id,
    updated_at = now();
