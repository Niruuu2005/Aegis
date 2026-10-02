-- Migration: 0001_create_remediation_schema.sql
-- Enforces Rule 2 (Database-per-service isolation) and Rule 6 (Expand/Migrate/Contract)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

DO $$ BEGIN
    CREATE TYPE remediation_status AS ENUM (
        'DRAFT', 'APPROVAL_PENDING', 'APPROVED', 'PREFLIGHT_CAPTURED', 
        'EXECUTING', 'VERIFYING', 'RESOLVED', 'FAILED', 'ROLLING_BACK', 'ROLLED_BACK', 'CANCELLED'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE remediation_strategy AS ENUM ('ANSIBLE', 'BASH', 'POWERSHELL');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS remediation_plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    asset_id UUID NOT NULL,
    finding_ids UUID[] NOT NULL,
    status remediation_status NOT NULL DEFAULT 'DRAFT',
    strategy remediation_strategy NOT NULL,
    playbook_content TEXT NOT NULL,
    inverse_rollback_script TEXT,
    preflight_snapshot_hash VARCHAR(64),
    requires_approval BOOLEAN NOT NULL DEFAULT true,
    approved_by VARCHAR(128),
    approved_at TIMESTAMPTZ,
    executed_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    verification_scan_id UUID,
    correlation_id VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS remediation_execution_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    plan_id UUID NOT NULL REFERENCES remediation_plans(id) ON DELETE CASCADE,
    stage VARCHAR(64) NOT NULL,
    stdout TEXT,
    stderr TEXT,
    exit_code INTEGER,
    duration_ms INTEGER NOT NULL,
    attestation_event_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_remediation_plans_asset_id ON remediation_plans(asset_id);
CREATE INDEX IF NOT EXISTS idx_remediation_plans_status ON remediation_plans(status);
CREATE INDEX IF NOT EXISTS idx_remediation_logs_plan_id ON remediation_execution_logs(plan_id);
