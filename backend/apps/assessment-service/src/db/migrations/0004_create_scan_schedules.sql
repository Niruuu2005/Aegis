-- Migration 0004: Create Scan Schedules table for automated recurring compliance assessments
-- Domain 4.14: Recurring Cron Scan Schedules

CREATE TABLE IF NOT EXISTS scan_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  cron_expression VARCHAR(100) NOT NULL,
  policy_id UUID NOT NULL,
  asset_id UUID,
  network_zone VARCHAR(100) NOT NULL DEFAULT 'default',
  enabled BOOLEAN NOT NULL DEFAULT true,
  next_run_at TIMESTAMPTZ,
  last_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index to quickly query due schedules for the polling worker
CREATE INDEX IF NOT EXISTS idx_scan_schedules_next_run 
  ON scan_schedules(next_run_at) 
  WHERE enabled = true;

CREATE INDEX IF NOT EXISTS idx_scan_schedules_policy_id 
  ON scan_schedules(policy_id);
