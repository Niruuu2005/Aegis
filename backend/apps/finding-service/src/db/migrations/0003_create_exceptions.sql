-- AEGIS SCM Finding Database Migration 0003
-- Tables: exception_requests, exception_approvals
-- Implements risk acceptance workflows and segregation of duties

CREATE TABLE IF NOT EXISTS exception_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    finding_id UUID NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
    requested_by VARCHAR(100) NOT NULL,
    reason TEXT NOT NULL,
    duration_days INT NOT NULL DEFAULT 30,
    expires_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exception_approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exception_id UUID NOT NULL REFERENCES exception_requests(id) ON DELETE CASCADE,
    approved_by VARCHAR(100) NOT NULL,
    action VARCHAR(20) NOT NULL CHECK (action IN ('APPROVED', 'REJECTED')),
    comment TEXT,
    decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exceptions_finding_id ON exception_requests (finding_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_status ON exception_requests (status);
CREATE INDEX IF NOT EXISTS idx_exceptions_expires ON exception_requests (expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_exception_approvals_single ON exception_approvals (exception_id);
