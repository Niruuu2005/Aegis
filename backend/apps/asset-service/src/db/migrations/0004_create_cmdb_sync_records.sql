-- 0004_create_cmdb_sync_records.sql
-- Dedicated database: asset_db
-- Ledger of CMDB synchronizations (ServiceNow / Jira)

CREATE TABLE IF NOT EXISTS cmdb_sync_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    external_system VARCHAR(50) NOT NULL,
    direction VARCHAR(20) NOT NULL,
    synced_count INT NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'COMPLETED',
    checksum VARCHAR(64) NOT NULL,
    details JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cmdb_sync_logs_system ON cmdb_sync_logs(external_system);
CREATE INDEX IF NOT EXISTS idx_cmdb_sync_logs_created_at ON cmdb_sync_logs(created_at);
