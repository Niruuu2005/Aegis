-- AEGIS SCM Finding Database Migration 0004
-- Tables: suppression_rules, kernel_drift_events, attack_path_evaluations
-- Extends findings table with suppression metadata and SUPPRESSED status
-- Schema isolation: finding_db (Golden Rule 2 & 6)

-- 1. False Positive Suppression Rules Table
CREATE TABLE IF NOT EXISTS suppression_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    control_id VARCHAR(100),
    asset_id UUID,
    evidence_pattern TEXT,
    justification TEXT NOT NULL,
    created_by VARCHAR(100) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_suppression_control ON suppression_rules (control_id);
CREATE INDEX IF NOT EXISTS idx_suppression_asset ON suppression_rules (asset_id);
CREATE INDEX IF NOT EXISTS idx_suppression_active_expires ON suppression_rules (is_active, expires_at);

-- 2. Alter findings to link with suppressions and support SUPPRESSED status
ALTER TABLE findings ADD COLUMN IF NOT EXISTS is_suppressed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE findings ADD COLUMN IF NOT EXISTS suppression_id UUID REFERENCES suppression_rules(id) ON DELETE SET NULL;

ALTER TABLE findings DROP CONSTRAINT IF EXISTS findings_status_check;
ALTER TABLE findings ADD CONSTRAINT findings_status_check CHECK (
    status IN ('OPEN', 'UNDER_REVIEW', 'EXCEPTION_GRANTED', 'FIXED_PENDING_VALIDATION', 'CLOSED', 'SUPPRESSED')
);

ALTER TABLE findings DROP CONSTRAINT IF EXISTS findings_risk_score_check;
ALTER TABLE findings ADD CONSTRAINT findings_risk_score_check CHECK (
    risk_score >= 0.0 AND risk_score <= 100.0
);

CREATE INDEX IF NOT EXISTS idx_findings_suppressed ON findings (is_suppressed);

-- 3. Real-Time Kernel / eBPF File Drift Events Table
CREATE TABLE IF NOT EXISTS kernel_drift_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id UUID NOT NULL,
    file_path VARCHAR(512) NOT NULL,
    syscall VARCHAR(50) NOT NULL,
    process_name VARCHAR(100),
    process_pid INT,
    user_id INT,
    severity VARCHAR(20) NOT NULL DEFAULT 'HIGH' CHECK (severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
    event_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    diff_summary TEXT,
    raw_event JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kernel_drift_asset ON kernel_drift_events (asset_id);
CREATE INDEX IF NOT EXISTS idx_kernel_drift_severity ON kernel_drift_events (severity);
CREATE INDEX IF NOT EXISTS idx_kernel_drift_timestamp ON kernel_drift_events (event_timestamp DESC);

-- 4. Graph-Based Toxic Combination & Attack Path Evaluations Table
CREATE TABLE IF NOT EXISTS attack_path_evaluations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id UUID NOT NULL,
    blast_radius_score NUMERIC(5,2) NOT NULL CHECK (blast_radius_score >= 0.0 AND blast_radius_score <= 100.0),
    toxic_combination_detected BOOLEAN NOT NULL DEFAULT FALSE,
    attack_path_graph JSONB NOT NULL DEFAULT '{}'::jsonb,
    vector_details JSONB NOT NULL DEFAULT '[]'::jsonb,
    evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attack_path_asset ON attack_path_evaluations (asset_id);
CREATE INDEX IF NOT EXISTS idx_attack_path_toxic ON attack_path_evaluations (toxic_combination_detected);
CREATE INDEX IF NOT EXISTS idx_attack_path_score ON attack_path_evaluations (blast_radius_score DESC);
