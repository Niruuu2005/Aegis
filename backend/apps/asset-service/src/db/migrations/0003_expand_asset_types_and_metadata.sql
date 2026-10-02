-- 0003_expand_asset_types_and_metadata.sql
-- Dedicated database: asset_db
-- Expand assets schema to support Windows AD, Cloud CSPM, K8s, Network Appliances, and Ephemeral Lifecycles

ALTER TABLE assets ADD COLUMN IF NOT EXISTS asset_type VARCHAR(50) NOT NULL DEFAULT 'server';
ALTER TABLE assets ADD COLUMN IF NOT EXISTS lifecycle_state VARCHAR(50) NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE assets ADD COLUMN IF NOT EXISTS platform_metadata JSONB DEFAULT '{}'::jsonb;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_assets_asset_type ON assets(asset_type);
CREATE INDEX IF NOT EXISTS idx_assets_lifecycle_state ON assets(lifecycle_state);
CREATE INDEX IF NOT EXISTS idx_assets_last_seen_at ON assets(last_seen_at);
