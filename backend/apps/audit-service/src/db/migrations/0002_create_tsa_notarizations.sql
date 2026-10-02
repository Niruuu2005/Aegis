-- AEGIS SCM Audit Database Migration 0002
-- Table: audit_tsa_notarizations
-- Implements RFC 3161 Trusted Timestamping Authority (TSA) Tokens and Blockchain Merkle Attestation

CREATE TABLE IF NOT EXISTS audit_tsa_notarizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ledger_head_hash VARCHAR(64) NOT NULL,
    sequence_range_start BIGINT NOT NULL,
    sequence_range_end BIGINT NOT NULL,
    tsa_authority VARCHAR(255) NOT NULL,
    tsa_policy_oid VARCHAR(100) NOT NULL DEFAULT '2.16.840.1.113733.1.7.23.1',
    tsa_serial_number VARCHAR(128) NOT NULL,
    generalized_time VARCHAR(50) NOT NULL,
    nonce VARCHAR(64) NOT NULL,
    rfc3161_token_der_b64 TEXT NOT NULL,
    blockchain_network VARCHAR(50) NOT NULL DEFAULT 'ethereum-mainnet',
    blockchain_tx_hash VARCHAR(66) NOT NULL,
    blockchain_merkle_root VARCHAR(66) NOT NULL,
    blockchain_block_height BIGINT NOT NULL,
    notarized_by VARCHAR(100) NOT NULL DEFAULT 'SYSTEM',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tsa_head_hash ON audit_tsa_notarizations (ledger_head_hash);
CREATE INDEX IF NOT EXISTS idx_tsa_created_at ON audit_tsa_notarizations (created_at DESC);
