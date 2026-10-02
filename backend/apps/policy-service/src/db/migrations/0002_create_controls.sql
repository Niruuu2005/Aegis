-- 0002_create_controls.sql
-- Establishes controls table with technical assertions and expected states

CREATE TABLE IF NOT EXISTS controls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    policy_version_id UUID NOT NULL REFERENCES policy_versions(id) ON DELETE CASCADE,
    control_code VARCHAR(100) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    severity VARCHAR(50) NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    platform VARCHAR(50) NOT NULL CHECK (platform IN ('linux', 'windows', 'database', 'network', 'kubernetes', 'cloud')),
    command_assertion TEXT NOT NULL,
    operator VARCHAR(50) NOT NULL DEFAULT 'equals' CHECK (operator IN ('equals', 'not_equals', 'contains', 'regex_match', 'numeric_gte', 'numeric_lte', 'in_list')),
    expected_value JSONB NOT NULL DEFAULT '{}'::jsonb,
    remediation_script TEXT,
    remediation_type VARCHAR(50) DEFAULT 'shell' CHECK (remediation_type IN ('shell', 'ansible', 'powershell')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_version_control UNIQUE(policy_version_id, control_code)
);

CREATE INDEX IF NOT EXISTS idx_controls_version ON controls(policy_version_id);
CREATE INDEX IF NOT EXISTS idx_controls_severity ON controls(severity);
CREATE INDEX IF NOT EXISTS idx_controls_code ON controls(control_code);
