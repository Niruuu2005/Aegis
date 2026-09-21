-- Policy mappings
CREATE TABLE IF NOT EXISTS policy_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_version_id UUID NOT NULL REFERENCES policy_versions(id),
  asset_group_id UUID NOT NULL REFERENCES asset_groups(id),
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (policy_version_id, asset_group_id)
);
