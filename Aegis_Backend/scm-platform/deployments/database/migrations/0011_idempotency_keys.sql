-- Idempotency keys for API operations
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key VARCHAR(255) PRIMARY KEY,
  operation VARCHAR(50) NOT NULL,
  actor_id UUID,
  request_hash VARCHAR(64) NOT NULL,
  response_body JSONB,
  response_status INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_idempotency_created_at ON idempotency_keys (created_at);
