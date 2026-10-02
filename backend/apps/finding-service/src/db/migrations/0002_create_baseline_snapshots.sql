-- AEGIS SCM Finding Database Migration 0002
-- Table: baseline_snapshots
-- Captures state snapshots for configuration drift tracking and diffing

CREATE TABLE IF NOT EXISTS baseline_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id UUID NOT NULL,
    assessment_id UUID,
    captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    state_hash VARCHAR(64) NOT NULL,
    raw_state JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_golden_baseline BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_snapshots_asset_time ON baseline_snapshots (asset_id, captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_snapshots_golden ON baseline_snapshots (asset_id, is_golden_baseline) WHERE is_golden_baseline = TRUE;
