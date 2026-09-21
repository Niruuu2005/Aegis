-- P1: report schedule next_run tracking
ALTER TABLE report_schedules
  ADD COLUMN IF NOT EXISTS next_run_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_run_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_report_schedules_next_run
  ON report_schedules (enabled, next_run_at);
