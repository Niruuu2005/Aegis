-- Migration: 0002_create_remediation_extensions.sql
-- Implements Domain 6: Multi-sig approvals, Canary rollout, Verification, and Freeze windows
-- Database-per-service isolation: remediation_db (Rule 2 & 6)

-- 1. Dual-Custodian Multi-Signature Approvals Table
CREATE TABLE IF NOT EXISTS remediation_approvals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    plan_id UUID NOT NULL REFERENCES remediation_plans(id) ON DELETE CASCADE,
    approver_id VARCHAR(128) NOT NULL,
    role VARCHAR(64) NOT NULL,
    decision VARCHAR(32) NOT NULL DEFAULT 'APPROVED',
    signature_hash VARCHAR(64) NOT NULL,
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(plan_id, approver_id)
);

CREATE INDEX IF NOT EXISTS idx_remediation_approvals_plan ON remediation_approvals(plan_id);

-- 2. Expand remediation_plans with multi-sig, canary, and verification columns
ALTER TABLE remediation_plans ADD COLUMN IF NOT EXISTS min_signatures_required INT NOT NULL DEFAULT 1;
ALTER TABLE remediation_plans ADD COLUMN IF NOT EXISTS signatures_count INT NOT NULL DEFAULT 0;
ALTER TABLE remediation_plans ADD COLUMN IF NOT EXISTS canary_percentage INT DEFAULT NULL;
ALTER TABLE remediation_plans ADD COLUMN IF NOT EXISTS canary_status VARCHAR(32) DEFAULT NULL;
ALTER TABLE remediation_plans ADD COLUMN IF NOT EXISTS verification_status VARCHAR(32) DEFAULT NULL;
ALTER TABLE remediation_plans ADD COLUMN IF NOT EXISTS rollback_triggered_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE remediation_plans ADD COLUMN IF NOT EXISTS rollback_reason TEXT DEFAULT NULL;

-- 3. Remediation Change-Freeze Windows Table
CREATE TABLE IF NOT EXISTS remediation_freeze_windows (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    reason TEXT NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by VARCHAR(128) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_freeze_windows_active ON remediation_freeze_windows(is_active, start_time, end_time);
