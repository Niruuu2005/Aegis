-- 0001_create_assets.sql
-- Dedicated database: asset_db

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hostname VARCHAR(255) NOT NULL UNIQUE,
    ip_address VARCHAR(45) NOT NULL,
    os_type VARCHAR(50) NOT NULL,
    environment VARCHAR(50) NOT NULL DEFAULT 'prod',
    criticality VARCHAR(50) NOT NULL DEFAULT 'tier_1',
    network_zone VARCHAR(100) NOT NULL DEFAULT 'default',
    credential_ref VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    tags TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assets_environment ON assets(environment);
CREATE INDEX IF NOT EXISTS idx_assets_status ON assets(status);
CREATE INDEX IF NOT EXISTS idx_assets_network_zone ON assets(network_zone);
CREATE INDEX IF NOT EXISTS idx_assets_os_type ON assets(os_type);
