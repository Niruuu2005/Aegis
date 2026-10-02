-- 0002_create_scan_results.sql
-- Establishes scan_results table in assessment_db

CREATE TABLE IF NOT EXISTS scan_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_job_id UUID NOT NULL REFERENCES scan_jobs(id) ON DELETE CASCADE,
    total_controls INT NOT NULL DEFAULT 0,
    passed_controls INT NOT NULL DEFAULT 0,
    failed_controls INT NOT NULL DEFAULT 0,
    errored_controls INT NOT NULL DEFAULT 0,
    compliance_score NUMERIC(5,2) DEFAULT 0.00,
    collector_id VARCHAR(100),
    execution_duration_ms INT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scan_results_job ON scan_results(scan_job_id);
