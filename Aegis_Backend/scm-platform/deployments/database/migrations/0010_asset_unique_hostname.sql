-- Add unique constraint for asset hostname
CREATE UNIQUE INDEX IF NOT EXISTS idx_assets_hostname ON assets (hostname);
ALTER TABLE assets ADD CONSTRAINT uq_assets_hostname UNIQUE USING INDEX idx_assets_hostname;
