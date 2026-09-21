# Migration Strategy

## 1. Goal

Make the SCM implementation easy to migrate across four dimensions:

- From documentation to working platform.
- From MVP to production scale.
- From custom build to ARCON product configuration/integration if required.
- From one deployment environment to another without losing audit history.

## 2. Migration principles

- Version public APIs under `/api/v1`.
- Keep policy versions immutable after publication.
- Never hard-delete audited history.
- Use soft lifecycle states for assets, policies, findings, and exceptions.
- Separate evidence/report blobs from transactional metadata.
- Make database migrations reviewable, repeatable, and reversible where practical.
- Make backfills idempotent.
- Store integration mappings explicitly.
- Treat secrets as external references, not migrated values.
- Record non-reversible decisions in ADRs.

## 3. Migration layers

| Layer | Migration concern | Strategy |
|---|---|---|
| Data | Schema changes, backfills, retention | Versioned SQL migrations and idempotent backfill scripts |
| API | Endpoint evolution | `/api/v1` compatibility, additive changes first, version bump for breaking changes |
| Policy | Baseline evolution | Immutable published versions and explicit mappings |
| Evidence | Large/sensitive payloads | Object store path references, hashes, encryption, retention |
| Integrations | CMDB/ticket/SIEM/vault mappings | Connector config and mapping tables |
| Deployment | Local/dev/QA/UAT/prod/DR | Environment-specific config and infrastructure modules |
| Security | Secrets, RBAC, audit | Seeded roles, object permissions, vault references, append-only audit |

## 4. Data migration plan

### 4.1 Baseline

Use `deployments/database/migrations/0001_initial_schema.sql` to create core tables and indexes.

Use `deployments/database/migrations/0002_seed_reference_data.sql` to seed:

- System roles.
- Permissions.
- Role-permission mappings.
- Reference values where the schema uses lookup rows instead of enums.

### 4.2 Migration review checklist

Every migration must answer:

- Is it backward compatible?
- Does it lock large tables?
- Does it rewrite historical evidence?
- Does it need a backfill?
- Is the backfill idempotent?
- Is rollback possible?
- What is the validation query?
- What is the production runtime estimate?

### 4.3 Backfill pattern

```text
prepare nullable column
  -> deploy application that writes both old and new fields
  -> run idempotent backfill in batches
  -> validate parity
  -> enforce NOT NULL or constraints
  -> remove old field in later release
```

### 4.4 Audit-preserving deletion

Use status transitions instead of hard deletes:

- `asset.status = decommissioned`
- `policy.status = retired`
- `policy_version.status = retired`
- `finding.status = closed` or `false_positive`
- `exception_request.status = revoked` or `expired`

## 5. API migration plan

Use additive changes within `/api/v1`:

- Add optional fields.
- Add new endpoints.
- Add new enum values only after clients are prepared.
- Keep existing response fields stable.

Breaking changes require:

- `/api/v2` or explicit compatibility window.
- Migration guide.
- Dual-read/dual-write where necessary.
- Client readiness sign-off.

## 6. Policy migration plan

Policy versions are the central migration mechanism.

When a baseline changes:

1. Create a draft policy version.
2. Add or modify controls in draft.
3. Review framework mappings.
4. Publish immutable version with change summary.
5. Map the new version to asset groups.
6. Keep historical scan results linked to the old version.
7. Retire old mappings after validation.

Do not mutate a published version to "fix history".

## 7. Evidence migration plan

Evidence migration is high risk because auditors rely on it.

Rules:

- Store evidence metadata in the database.
- Store large or sensitive evidence payloads in a dedicated evidence store.
- Store evidence hash in scan result metadata.
- Preserve scanner identity and collection timestamp.
- Encrypt sensitive evidence.
- Restrict evidence delete operations.
- Log evidence access and download.

If evidence storage changes, migrate by reference:

```text
write new evidence to new store
  -> copy old evidence in batches
  -> verify hash parity
  -> update file_location/object_key references
  -> keep old store read-only through retention window
```

## 8. Integration migration plan

| Integration | Migration pattern |
|---|---|
| CMDB | Import into staging table, validate field mappings, upsert assets by source key |
| Ticketing | Store external ticket ID and sync status; retry failures |
| SIEM | Use event queue and delivery log; avoid blocking business workflow |
| Vault/PAM | Store credential references only; never export/import raw secret values |
| SSO | Keep break-glass local admin, map groups to roles, test MFA and session policy |
| Email/notifications | Use templates with no secrets; store delivery status |

## 9. Environment migration path

```text
local
  -> dev
  -> QA
  -> UAT
  -> pre-prod
  -> production pilot
  -> full production
  -> DR validation
```

Promotion criteria:

- Build passes.
- Migration applies cleanly.
- Smoke tests pass.
- RBAC/security tests pass.
- No P0 defects.
- Rollback plan exists.
- Operational checklist is updated.

## 10. ARCON product fit-gap migration

If this work migrates into an ARCON deployment rather than a custom build:

1. Map each backlog story to native ARCON capability, configuration, customization, integration, or custom extension.
2. Replace build tasks with configuration tasks where native feature exists.
3. Validate ARCON-specific schemas, APIs, roles, installers, and scanner behavior against official docs.
4. Keep this pack as a requirements and acceptance matrix.
5. Use the migration checklist to avoid losing auditability, evidence integrity, and RBAC intent.

## 11. Rollback strategy

| Change type | Rollback approach |
|---|---|
| Code | Redeploy previous artifact |
| Config | Restore previous environment configuration |
| Database additive migration | Leave unused fields/tables in place until next cleanup |
| Database destructive migration | Avoid in same release; require backup and explicit approval |
| Policy publish | Retire mapping and remap previous policy version |
| Scanner plugin | Disable plugin version and reschedule affected scans |
| Integration connector | Disable connector and drain/retry queue |
| Evidence store | Keep old store read-only until hash validation and retention complete |

## 12. Migration acceptance criteria

A migration is accepted when:

- Schema version is recorded.
- Data validation queries pass.
- Application starts and health checks pass.
- Smoke scan succeeds.
- Audit logging works.
- Report generation works.
- Rollback procedure has been tested or formally waived.
- Operations accepts monitoring and runbook updates.
