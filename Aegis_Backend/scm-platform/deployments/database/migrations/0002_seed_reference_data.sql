-- SCM Platform reference seed data
-- Safe to rerun.

INSERT INTO permissions (code, module, description) VALUES
  ('asset.read', 'asset', 'View assets'),
  ('asset.write', 'asset', 'Create and update assets'),
  ('asset.decommission', 'asset', 'Soft-decommission assets'),
  ('policy.read', 'policy', 'View policies and controls'),
  ('policy.create', 'policy', 'Create policy drafts'),
  ('policy.update', 'policy', 'Update editable policy drafts'),
  ('policy.publish', 'policy', 'Publish policy versions'),
  ('scan.read', 'scan', 'View scans and scan results'),
  ('scan.run', 'scan', 'Run scans'),
  ('scan.cancel', 'scan', 'Cancel scans'),
  ('finding.read', 'finding', 'View findings'),
  ('finding.assign', 'finding', 'Assign findings'),
  ('finding.update', 'finding', 'Update finding status and comments'),
  ('exception.request', 'exception', 'Request exceptions'),
  ('exception.approve', 'exception', 'Approve or reject exceptions'),
  ('exception.read', 'exception', 'View exceptions'),
  ('report.read', 'report', 'View reports'),
  ('report.generate', 'report', 'Generate reports'),
  ('audit.read', 'audit', 'Read audit trail'),
  ('admin.manage_users', 'admin', 'Manage users and roles'),
  ('admin.manage_integrations', 'admin', 'Manage integrations'),
  ('worker.scan', 'internal', 'Scanner worker job processing permission'),
  ('worker.report', 'internal', 'Report worker processing permission'),
  ('worker.integration', 'internal', 'Integration worker processing permission')
ON CONFLICT (code) DO UPDATE
SET module = EXCLUDED.module,
    description = EXCLUDED.description;

INSERT INTO roles (name, description, is_system) VALUES
  ('Platform Admin', 'System configuration, integrations, user management', true),
  ('Security Admin', 'Policies, scans, findings, dashboards', true),
  ('Policy Manager', 'Create, edit, and publish policies', true),
  ('Asset Owner', 'View assigned assets and findings, update remediation', true),
  ('Risk Approver', 'Approve or reject exception requests', true),
  ('Auditor', 'Read-only access to reports, evidence, and audit logs', true),
  ('Report Viewer', 'Dashboard and report read access', true),
  ('Scanner Service Account', 'Internal scanner worker permissions only', true)
ON CONFLICT (name) DO UPDATE
SET description = EXCLUDED.description,
    is_system = EXCLUDED.is_system;

WITH role_permission_map(role_name, permission_code) AS (
  VALUES
    ('Platform Admin', 'asset.read'),
    ('Platform Admin', 'asset.write'),
    ('Platform Admin', 'asset.decommission'),
    ('Platform Admin', 'policy.read'),
    ('Platform Admin', 'policy.create'),
    ('Platform Admin', 'policy.update'),
    ('Platform Admin', 'policy.publish'),
    ('Platform Admin', 'scan.read'),
    ('Platform Admin', 'scan.run'),
    ('Platform Admin', 'scan.cancel'),
    ('Platform Admin', 'finding.read'),
    ('Platform Admin', 'finding.assign'),
    ('Platform Admin', 'finding.update'),
    ('Platform Admin', 'exception.request'),
    ('Platform Admin', 'exception.approve'),
    ('Platform Admin', 'exception.read'),
    ('Platform Admin', 'report.read'),
    ('Platform Admin', 'report.generate'),
    ('Platform Admin', 'audit.read'),
    ('Platform Admin', 'admin.manage_users'),
    ('Platform Admin', 'admin.manage_integrations'),

    ('Security Admin', 'asset.read'),
    ('Security Admin', 'asset.write'),
    ('Security Admin', 'policy.read'),
    ('Security Admin', 'policy.create'),
    ('Security Admin', 'policy.update'),
    ('Security Admin', 'policy.publish'),
    ('Security Admin', 'scan.read'),
    ('Security Admin', 'scan.run'),
    ('Security Admin', 'scan.cancel'),
    ('Security Admin', 'finding.read'),
    ('Security Admin', 'finding.assign'),
    ('Security Admin', 'finding.update'),
    ('Security Admin', 'exception.request'),
    ('Security Admin', 'exception.approve'),
    ('Security Admin', 'exception.read'),
    ('Security Admin', 'report.read'),
    ('Security Admin', 'report.generate'),
    ('Security Admin', 'audit.read'),

    ('Policy Manager', 'policy.read'),
    ('Policy Manager', 'policy.create'),
    ('Policy Manager', 'policy.update'),
    ('Policy Manager', 'policy.publish'),
    ('Policy Manager', 'audit.read'),

    ('Asset Owner', 'asset.read'),
    ('Asset Owner', 'finding.read'),
    ('Asset Owner', 'finding.update'),
    ('Asset Owner', 'exception.request'),
    ('Asset Owner', 'exception.read'),
    ('Asset Owner', 'report.read'),

    ('Risk Approver', 'finding.read'),
    ('Risk Approver', 'exception.approve'),
    ('Risk Approver', 'exception.read'),
    ('Risk Approver', 'report.read'),
    ('Risk Approver', 'audit.read'),

    ('Auditor', 'asset.read'),
    ('Auditor', 'policy.read'),
    ('Auditor', 'scan.read'),
    ('Auditor', 'finding.read'),
    ('Auditor', 'exception.read'),
    ('Auditor', 'report.read'),
    ('Auditor', 'audit.read'),

    ('Report Viewer', 'report.read'),
    ('Report Viewer', 'asset.read'),
    ('Report Viewer', 'finding.read'),

    ('Scanner Service Account', 'worker.scan'),
    ('Scanner Service Account', 'scan.read')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_permission_map rpm
JOIN roles r ON r.name = rpm.role_name
JOIN permissions p ON p.code = rpm.permission_code
ON CONFLICT DO NOTHING;

INSERT INTO app_users (id, username, email, display_name, password_hash, status) VALUES
  ('00000000-0000-0000-0000-000000000001', 'security.admin', 'security.admin@example.invalid', 'Security Admin', 'b6472b3c39e4acd3d759fa5d77f0ebfe:1bdf088706b12c927b71a197643ae4ba7b4f62088e7ab21c503aca3b77440eae', 'active'),
  ('00000000-0000-0000-0000-000000000002', 'auditor', 'auditor@example.invalid', 'Auditor', 'b6472b3c39e4acd3d759fa5d77f0ebfe:1bdf088706b12c927b71a197643ae4ba7b4f62088e7ab21c503aca3b77440eae', 'active'),
  ('00000000-0000-0000-0000-000000000003', 'asset.owner', 'asset.owner@example.invalid', 'Asset Owner', 'b6472b3c39e4acd3d759fa5d77f0ebfe:1bdf088706b12c927b71a197643ae4ba7b4f62088e7ab21c503aca3b77440eae', 'active')
ON CONFLICT (username) DO NOTHING;

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM app_users u
JOIN roles r ON (
  (u.username = 'security.admin' AND r.name = 'Security Admin') OR
  (u.username = 'auditor' AND r.name = 'Auditor') OR
  (u.username = 'asset.owner' AND r.name = 'Asset Owner')
)
ON CONFLICT DO NOTHING;
