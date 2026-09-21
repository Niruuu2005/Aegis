-- Migration 0014: Enterprise Simulation Network Assets & Groups
-- Registers DMZ and Internal Secure target nodes for distributed multi-zone scanning.

-- 1. Register DMZ and Internal Assets
INSERT INTO assets (
  id, hostname, fqdn, ip_address, technology_type, environment, criticality,
  owner_user_id, fallback_owner_user_id, status, tags, source, source_external_id
) VALUES
(
  'cccccccc-cccc-cccc-cccc-000000000001',
  'target-web-01',
  'target-web-01.dmz.local',
  '172.28.20.15',
  'linux',
  'prod',
  'critical',
  '00000000-0000-0000-0000-000000000003',
  NULL,
  'active',
  '{"zone":"dmz","network_zone":"dmz","ssh_port":"22","scan":"live","tier":"web","description":"DMZ Public Web Server (Intentional Drift)"}'::jsonb,
  'enterprise-sim',
  'target-web-01'
),
(
  'cccccccc-cccc-cccc-cccc-000000000002',
  'target-db-01',
  'target-db-01.internal.local',
  '172.28.30.15',
  'linux',
  'prod',
  'critical',
  '00000000-0000-0000-0000-000000000003',
  NULL,
  'active',
  '{"zone":"internal","network_zone":"internal","ssh_port":"22","scan":"live","tier":"database","description":"Internal Core Database Server (Hardened)"}'::jsonb,
  'enterprise-sim',
  'target-db-01'
)
ON CONFLICT (id) DO UPDATE
SET tags = EXCLUDED.tags,
    ip_address = EXCLUDED.ip_address,
    source_external_id = EXCLUDED.source_external_id,
    updated_at = now();

-- 2. Create Asset Groups for Network Segments
INSERT INTO asset_groups (id, name, type, description, created_by)
VALUES
(
  'dddddddd-dddd-dddd-dddd-000000000001',
  'DMZ Public Facing Assets',
  'static',
  'Assets located in the DMZ network zone monitored by scanner-dmz',
  '00000000-0000-0000-0000-000000000001'
),
(
  'dddddddd-dddd-dddd-dddd-000000000002',
  'Internal Secure Tier Assets',
  'static',
  'High-security internal database and backend tier monitored by scanner-internal',
  '00000000-0000-0000-0000-000000000001'
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name, description = EXCLUDED.description, updated_at = now();

-- 3. Link Assets to Groups
INSERT INTO asset_group_members (asset_group_id, asset_id)
VALUES
  ('dddddddd-dddd-dddd-dddd-000000000001', 'cccccccc-cccc-cccc-cccc-000000000001'),
  ('dddddddd-dddd-dddd-dddd-000000000002', 'cccccccc-cccc-cccc-cccc-000000000002')
ON CONFLICT (asset_group_id, asset_id) DO NOTHING;
