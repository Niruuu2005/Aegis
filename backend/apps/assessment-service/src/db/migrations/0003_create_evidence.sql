-- 0003_create_evidence.sql
-- Establishes evidence table with SHA-256 output verification in assessment_db

CREATE TABLE IF NOT EXISTS evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_result_id UUID NOT NULL REFERENCES scan_results(id) ON DELETE CASCADE,
    control_id UUID,
    control_code VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL CHECK (status IN ('PASS', 'FAIL', 'ERROR')),
    raw_output TEXT,
    exit_code INT,
    sha256_hash VARCHAR(64) NOT NULL,
    collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evidence_result ON evidence(scan_result_id);
CREATE INDEX IF NOT EXISTS idx_evidence_control ON evidence(control_code);
