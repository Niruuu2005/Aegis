-- Tenant foundation for explicit data ownership.
-- Existing records remain in the default tenant during migration.
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO tenants (id, name)
VALUES ('00000000-0000-0000-0000-000000000010', 'default')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) DEFAULT '00000000-0000-0000-0000-000000000010';
UPDATE app_users SET tenant_id = '00000000-0000-0000-0000-000000000010' WHERE tenant_id IS NULL;
ALTER TABLE app_users ALTER COLUMN tenant_id SET NOT NULL;

ALTER TABLE assets
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) DEFAULT '00000000-0000-0000-0000-000000000010';
UPDATE assets SET tenant_id = '00000000-0000-0000-0000-000000000010' WHERE tenant_id IS NULL;
ALTER TABLE assets ALTER COLUMN tenant_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS assets_tenant_id_idx ON assets(tenant_id);
CREATE INDEX IF NOT EXISTS app_users_tenant_id_idx ON app_users(tenant_id);
