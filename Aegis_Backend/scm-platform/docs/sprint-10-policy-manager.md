# Sprint 10 - Policy Manager MVP

## Goal

Create policy drafts and maintain draft version history for later control library and publishing workflows.

## Delivered

- Policy API:
  - `GET /api/v1/policies`
  - `POST /api/v1/policies`
  - `GET /api/v1/policies/{policy_id}`
  - `PATCH /api/v1/policies/{policy_id}`
- Policy version API:
  - `POST /api/v1/policies/{policy_id}/versions`
  - `GET /api/v1/policy-versions/{version_id}`
  - `PATCH /api/v1/policy-versions/{version_id}`
- Automatic initial draft version when a policy is created.
- Version history and `latest_version` returned with policy list/detail responses.
- Draft version change summaries can be edited.
- Policy write actions are protected by `policy.create` and `policy.update`.
- Policy and policy version writes create audit events.
- Policy manager panel in the web UI with policy list, detail form, version history, and draft version summary editing.
- OpenAPI contract updated for policy detail/update and policy version read/update paths.
- Unit tests for policy lifecycle, validation, audit events, and RBAC denial.

## Acceptance criteria status

| Acceptance criteria | Status |
|---|---|
| Policy draft can be created | Done |
| Policy draft can be edited | Done |
| Draft policy version is created | Done |
| Version history is visible | Done through API and UI |
| Policy list/detail UI exists | Done |

## Remaining hardening

- Persist policies and policy versions in PostgreSQL.
- Add control CRUD in Sprint 11.
- Add publish workflow and immutable published versions in Sprint 12.
- Add policy mapping to asset groups after published versions exist.
- Add optimistic concurrency or revision checks for simultaneous policy edits.
- Add object-level authorization for policy ownership boundaries.
