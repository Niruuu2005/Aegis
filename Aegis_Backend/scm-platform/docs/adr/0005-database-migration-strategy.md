# ADR-0005: Forward-Compatible Database Migrations

## Status

Accepted

## Context

The developer guide requires reversible migrations where practical, idempotent backfills, indexes for high-volume filters, and careful treatment of historical scan evidence.

## Decision

Use versioned SQL migrations. Prefer additive changes, staged backfills, and delayed destructive cleanup. Non-reversible migrations require explicit approval and rollback planning.

## Consequences

- Safer production upgrades.
- Easier pre-prod validation.
- Less risk to audit evidence and historical findings.

## Migration notes

Backfills must be restartable. Large table changes must include locking and runtime analysis before production rollout.
