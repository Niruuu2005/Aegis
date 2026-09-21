# CI/CD Pipeline

## 1. Pipeline stages

Recommended stages from the developer guide:

```text
lint
  -> unit tests
  -> build
  -> schema validation
  -> integration tests
  -> container scan
  -> SAST
  -> license scan
  -> migration test
  -> package
  -> publish artifact
  -> deploy to dev
  -> smoke tests
```

## 2. Required gates

| Gate | Requirement |
|---|---|
| Lint | No blocking style or static analysis failures |
| Unit tests | Core packages and services pass |
| Schema validation | SQL migrations apply to clean DB |
| API contract | OpenAPI parses and generated clients do not break |
| Integration tests | DB, queue, worker, report, and API paths pass |
| Security scan | No open critical/high findings |
| Migration test | Forward migration and rollback/compatibility plan validated |
| Smoke tests | Login, asset creation, policy publish, scan queue, dashboard, report |

## 3. Migration test pattern

For every release:

1. Create database at previous release schema.
2. Load production-sized synthetic data.
3. Apply new migrations.
4. Run validation queries.
5. Start new app version.
6. Execute smoke tests.
7. Validate rollback or compatibility path.

## 4. Release artifact rules

- Every artifact must be traceable to source commit/build ID.
- Container images must be scanned before deploy.
- Migrations must be packaged with release notes.
- Rollback artifact must remain available through the release window.
- Configuration changes must be versioned separately from secrets.

## 5. Smoke test checklist

- API health live/ready.
- Database connectivity.
- Queue connectivity.
- User login or SSO callback.
- RBAC-denied request returns 403.
- Asset create/list/detail.
- Policy draft/create/publish.
- Manual scan queues jobs.
- Dummy scanner completes job.
- Failed result creates finding.
- Compliance report queues and generates metadata.
- Audit event appears for write actions.
