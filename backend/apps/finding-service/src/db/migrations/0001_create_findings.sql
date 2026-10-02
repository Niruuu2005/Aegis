-- AEGIS SCM Finding Database Migration 0001
-- Table: findings
-- Schema isolation: finding_db (no cross-DB foreign keys)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS findings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id UUID NOT NULL,
    control_id VARCHAR(100) NOT NULL,
    control_title VARCHAR(255) NOT NULL DEFAULT '',
    policy_version_id UUID NOT NULL,
    assessment_id UUID,
    severity VARCHAR(20) NOT NULL CHECK (severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'UNDER_REVIEW', 'EXCEPTION_GRANTED', 'FIXED_PENDING_VALIDATION', 'CLOSED')),
    risk_score NUMERIC(5,2) NOT NULL CHECK (risk_score >= 1.0 AND risk_score <= 100.0),
    evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
    remediation_guidance TEXT,
    first_observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    sla_breach_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Idempotent scan result ingestion deduplication index
-- Ensures at most one active finding exists for a given (asset, control, policy_version)
CREATE UNIQUE INDEX IF NOT EXISTS idx_findings_active_dedup 
ON findings (asset_id, control_id, policy_version_id) 
WHERE status IN ('OPEN', 'UNDER_REVIEW', 'EXCEPTION_GRANTED', 'FIXED_PENDING_VALIDATION');

CREATE INDEX IF NOT EXISTS idx_findings_asset_id ON findings (asset_id);
CREATE INDEX IF NOT EXISTS idx_findings_status ON findings (status);
CREATE INDEX IF NOT EXISTS idx_findings_severity ON findings (severity);
CREATE INDEX IF NOT EXISTS idx_findings_risk_score ON findings (risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_findings_sla_breach ON findings (sla_breach_at);
