# Sprint 7 - Audit Logging Foundation

## Goal

Implement audit logging foundation so platform actions can be traced and searched.

## Delivered

- Audit event builder with sensitive-value redaction.
- Audit context capture for request ID, source IP, and user agent.
- Audit events for:
  - Local login
  - Asset create
  - Asset update
  - Asset decommission
- Audit search endpoint filters:
  - `actor_user_id`
  - `action`
  - `object_type`
  - `object_id`
  - `from`
  - `to`
- Route-level `audit.read` permission enforcement.
- Tests for audit filtering and login audit search.

## Acceptance criteria status

| Acceptance criteria | Status |
|---|---|
| Create/update/delete actions generate audit logs | Done for implemented asset routes |
| Audit search API exists | Done for implemented in-memory store |
| Audit events include actor/action/object/time | Done |
| Request context is captured | Done |
| Sensitive values are redacted | Implemented in audit helper |

## Remaining hardening

- Move audit events from memory to PostgreSQL append-only storage.
- Add failed login audit events and login rate limiting.
- Add audit export.
- Add tamper-evident chaining or WORM-compatible storage option.
- Add object-level authorization for audit visibility once ownership/team persistence exists.
