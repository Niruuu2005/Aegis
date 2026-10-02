-- 0003_create_framework_mappings.sql
-- Establishes framework_mappings for multi-framework compliance crosswalks

CREATE TABLE IF NOT EXISTS framework_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    control_id UUID NOT NULL REFERENCES controls(id) ON DELETE CASCADE,
    framework_name VARCHAR(100) NOT NULL CHECK (framework_name IN ('CIS', 'NIST', 'PCI-DSS', 'ISO-27001')),
    framework_version VARCHAR(50) NOT NULL,
    framework_control_id VARCHAR(100) NOT NULL,
    mapping_strength VARCHAR(50) NOT NULL DEFAULT 'direct' CHECK (mapping_strength IN ('direct', 'partial', 'related')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_control_framework UNIQUE(control_id, framework_name, framework_control_id)
);

CREATE INDEX IF NOT EXISTS idx_framework_name ON framework_mappings(framework_name);
CREATE INDEX IF NOT EXISTS idx_framework_control ON framework_mappings(control_id);
