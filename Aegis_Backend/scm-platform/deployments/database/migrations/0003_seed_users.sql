-- SCM Platform initial users seed data
-- Safe to rerun.

INSERT INTO app_users (id, username, email, display_name, password_hash, status, auth_provider) VALUES
  ('00000000-0000-0000-0000-000000000001', 'security.admin', 'security.admin@example.invalid', 'Security Admin', '298cac75669ae68368aaa9d091548c71:cf4b38e0a49008a902be35cc0a91ea0256d3f71ce1d17ca9f668f4095657178b', 'active', 'local'),
  ('00000000-0000-0000-0000-000000000002', 'auditor', 'auditor@example.invalid', 'Auditor', '298cac75669ae68368aaa9d091548c71:cf4b38e0a49008a902be35cc0a91ea0256d3f71ce1d17ca9f668f4095657178b', 'active', 'local'),
  ('00000000-0000-0000-0000-000000000003', 'asset.owner', 'asset.owner@example.invalid', 'Asset Owner', '298cac75669ae68368aaa9d091548c71:cf4b38e0a49008a902be35cc0a91ea0256d3f71ce1d17ca9f668f4095657178b', 'active', 'local'),
  ('00000000-0000-0000-0000-000000000004', 'risk.approver', 'risk.approver@example.invalid', 'Risk Approver', '298cac75669ae68368aaa9d091548c71:cf4b38e0a49008a902be35cc0a91ea0256d3f71ce1d17ca9f668f4095657178b', 'active', 'local'),
  ('00000000-0000-0000-0000-000000000005', 'policy.manager', 'policy.manager@example.invalid', 'Policy Manager', '298cac75669ae68368aaa9d091548c71:cf4b38e0a49008a902be35cc0a91ea0256d3f71ce1d17ca9f668f4095657178b', 'active', 'local'),
  ('00000000-0000-0000-0000-000000000006', 'report.viewer', 'report.viewer@example.invalid', 'Report Viewer', '298cac75669ae68368aaa9d091548c71:cf4b38e0a49008a902be35cc0a91ea0256d3f71ce1d17ca9f668f4095657178b', 'active', 'local'),
  ('00000000-0000-0000-0000-000000000007', 'platform.admin', 'platform.admin@example.invalid', 'Platform Admin', '298cac75669ae68368aaa9d091548c71:cf4b38e0a49008a902be35cc0a91ea0256d3f71ce1d17ca9f668f4095657178b', 'active', 'local'),
  ('11111111-1111-1111-1111-111111111111', 'test.owner', 'test.owner@example.invalid', 'Test Owner', '298cac75669ae68368aaa9d091548c71:cf4b38e0a49008a902be35cc0a91ea0256d3f71ce1d17ca9f668f4095657178b', 'active', 'local'),
  ('22222222-2222-2222-2222-222222222222', 'test.fallback', 'test.fallback@example.invalid', 'Test Fallback', '298cac75669ae68368aaa9d091548c71:cf4b38e0a49008a902be35cc0a91ea0256d3f71ce1d17ca9f668f4095657178b', 'active', 'local')
ON CONFLICT (id) DO UPDATE
SET password_hash = EXCLUDED.password_hash,
    status = EXCLUDED.status,
    display_name = EXCLUDED.display_name;

-- Assign roles
WITH user_role_map(username, role_name) AS (
  VALUES
    ('security.admin', 'Security Admin'),
    ('auditor', 'Auditor'),
    ('asset.owner', 'Asset Owner'),
    ('risk.approver', 'Risk Approver'),
    ('policy.manager', 'Policy Manager'),
    ('report.viewer', 'Report Viewer'),
    ('platform.admin', 'Platform Admin'),
    ('test.owner', 'Asset Owner'),
    ('test.fallback', 'Asset Owner')
)
INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM user_role_map urm
JOIN app_users u ON u.username = urm.username
JOIN roles r ON r.name = urm.role_name
ON CONFLICT DO NOTHING;
