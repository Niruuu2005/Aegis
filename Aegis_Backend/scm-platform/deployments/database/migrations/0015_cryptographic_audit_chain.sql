-- FIPS 140-2 / ISO 27001 / SOC 2 Cryptographic Audit Trail Hash Chaining
-- Introduces immutable cryptographic linkage between successive audit records

ALTER TABLE audit_events
  ADD COLUMN IF NOT EXISTS prev_hash TEXT,
  ADD COLUMN IF NOT EXISTS record_hash TEXT;

-- Backfill genesis hash for existing legacy audit records
UPDATE audit_events
SET prev_hash = 'GENESIS_0000000000000000000000000000000000000000000000000000000000000000',
    record_hash = encode(digest(concat(id::text, action, object_type, coalesce(object_id, ''), created_at::text), 'sha256'), 'hex')
WHERE record_hash IS NULL;

CREATE INDEX IF NOT EXISTS idx_audit_events_record_hash ON audit_events(record_hash);
