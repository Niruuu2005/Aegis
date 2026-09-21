-- Scan runtime tables: credentials, schedules, finding comments, notifications

CREATE TABLE IF NOT EXISTS scan_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'default',
  username TEXT,
  secret_encrypted TEXT NOT NULL,
  created_by UUID REFERENCES app_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (asset_id, label)
);

CREATE TABLE IF NOT EXISTS scan_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT,
  policy_version_id UUID NOT NULL REFERENCES policy_versions(id),
  asset_group_id UUID REFERENCES asset_groups(id),
  asset_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  cron_expression TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  created_by UUID REFERENCES app_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS finding_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_id UUID NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
  author_user_id UUID NOT NULL REFERENCES app_users(id),
  body TEXT NOT NULL,
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT finding_comment_body_not_blank CHECK (length(trim(body)) > 0)
);

CREATE TABLE IF NOT EXISTS notification_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_scan_credentials_asset ON scan_credentials(asset_id);
CREATE INDEX IF NOT EXISTS idx_scan_schedules_enabled_next ON scan_schedules(enabled, next_run_at);
CREATE INDEX IF NOT EXISTS idx_finding_comments_finding ON finding_comments(finding_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notification_events_status ON notification_events(status, created_at);
