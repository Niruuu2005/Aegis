# 06 - Developer Guide

## 1. Purpose

This guide explains how developers should build, maintain, and extend an SCM-style application or integration layer.

## 2. Suggested repository structure

```text
scm-platform/
  apps/
    web-ui/
    api-server/
    scanner-worker/
    report-worker/
    integration-worker/
  packages/
    shared-types/
    policy-engine/
    risk-engine/
    audit-lib/
    connector-sdk/
  plugins/
    linux/
    windows/
    database/
    network/
    cloud/
  docs/
  tests/
    unit/
    integration/
    e2e/
    security/
  deployments/
    docker/
    kubernetes/
    terraform/
  scripts/
```

## 3. Local development setup

### 3.1 Prerequisites

- Git
- Docker or Podman
- Runtime for chosen stack, such as Node.js, Java, Python, or Go
- PostgreSQL or compatible relational DB
- Redis/RabbitMQ/Kafka or another queue
- Object storage emulator if reports/evidence are stored externally

### 3.2 Environment variables

Example `.env`:

```bash
APP_ENV=local
DATABASE_URL=postgres://scm:scm@localhost:5432/scm
QUEUE_URL=redis://localhost:6379/0
JWT_ISSUER=scm-local
JWT_SECRET=change-me-in-dev-only
EVIDENCE_STORE_PATH=./data/evidence
REPORT_STORE_PATH=./data/reports
LOG_LEVEL=debug
```

Never commit real secrets. This is basic hygiene, yet somehow still a recurring industry incident.

## 4. Coding standards

- Use clear module boundaries.
- Keep scanner plugins isolated.
- Treat policy versions as immutable after publish.
- Use typed DTOs/contracts for API boundaries.
- Validate input at API and service levels.
- Do not log secrets, tokens, passwords, or raw private keys.
- Add audit events for every state-changing action.
- Write tests for risk scoring and workflow transitions.

## 5. Branching model

Recommended:

```text
main        -> production-ready
release/*   -> release stabilization
feature/*   -> new feature
bugfix/*    -> bug fix
hotfix/*    -> emergency production fix
```

## 6. Commit message format

```text
<type>(<scope>): <summary>
```

Examples:

```text
feat(scanner): add linux sshd config control plugin
fix(risk): correct critical asset multiplier
chore(api): add pagination to findings endpoint
docs(policy): document baseline versioning
```

## 7. Pull request checklist

- [ ] Requirement or ticket linked
- [ ] Unit tests added/updated
- [ ] Integration tests added where needed
- [ ] API contract updated
- [ ] Documentation updated
- [ ] Audit logging considered
- [ ] RBAC permissions checked
- [ ] Secrets not logged or committed
- [ ] Migration tested
- [ ] Backward compatibility reviewed

## 8. Service design rules

### 8.1 Asset Service

- Asset deletion must be soft delete/decommission.
- Asset ownership is mandatory for production assets.
- Asset tags should be normalized for filtering.

### 8.2 Policy Service

- Published policy versions are immutable.
- Draft versions can be edited.
- Retired policies remain visible for historical scan results.

### 8.3 Scan Orchestrator

- Scan jobs must be idempotent where possible.
- One failed asset must not fail the whole batch.
- Job timeout must be configurable by technology type.

### 8.4 Scanner Plugin SDK

Each plugin should implement:

```text
metadata()
validate_config()
connect()
collect(control)
evaluate(control, evidence)
disconnect()
```

### 8.5 Risk Engine

Risk scoring should be deterministic and explainable.

Example formula:

```text
risk_score = control_severity_weight * asset_criticality_weight * exposure_weight
```

Example weights:

| Factor | Weight |
|---|---|
| Critical control | 10 |
| High control | 7 |
| Medium control | 4 |
| Low control | 1 |
| Critical asset | 1.5 |
| High asset | 1.2 |
| Medium asset | 1.0 |
| Low asset | 0.8 |

## 9. Database migration rules

- Migrations must be reversible when practical.
- Never rewrite historical scan evidence casually.
- Backfill scripts must be idempotent.
- Add indexes for new high-volume filters.
- Test migrations with production-sized sample data.

## 10. Logging standards

Log structure:

```json
{
  "timestamp": "2026-06-04T10:30:00Z",
  "level": "INFO",
  "service": "scanner-worker",
  "request_id": "req-123",
  "scan_job_id": "job-uuid",
  "message": "Scan job completed"
}
```

Do not log:

- Passwords
- Tokens
- Private keys
- Full credential command output
- Sensitive evidence values without masking

## 11. Error handling

Use stable error codes:

| Code | Meaning |
|---|---|
| VALIDATION_ERROR | Bad request data |
| UNAUTHORIZED | Not authenticated |
| FORBIDDEN | Authenticated but no permission |
| NOT_FOUND | Object not found |
| CONFLICT | State conflict or duplicate |
| SCAN_CONNECTION_FAILED | Scanner could not connect |
| SCAN_TIMEOUT | Scan exceeded timeout |
| POLICY_VERSION_IMMUTABLE | Attempted edit of published policy |

## 12. Feature development workflow

```text
1. Read requirement
2. Update API contract if needed
3. Update data model/migration
4. Implement service logic
5. Add audit events
6. Add RBAC checks
7. Add tests
8. Update docs
9. Open PR
10. Run CI pipeline
11. Security review if sensitive
12. Merge after approval
```

## 13. CI/CD pipeline

Recommended stages:

```text
lint
unit tests
build
schema validation
integration tests
container scan
SAST
license scan
migration test
package
publish artifact
deploy to dev
smoke tests
```

## 14. Definition of done

A feature is done only when:

- It works.
- It is tested.
- It is documented.
- It has audit logging where required.
- It follows RBAC rules.
- It has no known critical/high security issues.
- It can be deployed and rolled back.

A feature that only works on the developer laptop is not done. It is folklore.
