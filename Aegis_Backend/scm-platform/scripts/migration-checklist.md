# Migration Checklist

Use this checklist before applying a migration outside local development.

## Pre-migration

- [ ] Release build is frozen.
- [ ] Migration scripts are reviewed.
- [ ] Backup is completed.
- [ ] Rollback or compatibility path is documented.
- [ ] Expected runtime is estimated.
- [ ] Locking impact is understood.
- [ ] Validation queries are prepared.
- [ ] Operations window is approved.

## Apply

- [ ] Put application in required deployment mode.
- [ ] Apply migration.
- [ ] Capture schema version.
- [ ] Run validation queries.
- [ ] Start or restart services.
- [ ] Verify health checks.

## Post-migration

- [ ] Run smoke tests.
- [ ] Confirm audit logging.
- [ ] Confirm report generation.
- [ ] Confirm scanner queue processing.
- [ ] Monitor errors and queue depth.
- [ ] Confirm dashboard loads.
- [ ] Record migration result and timestamp.

## Rollback decision

Rollback if:

- Health checks fail and cannot be restored quickly.
- Data validation fails.
- Critical workflow is broken.
- Security control is bypassed.
- Audit logging fails.
