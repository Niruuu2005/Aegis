# Sprint 9 - Asset Groups

## Goal

Group assets for policy mapping and scans using static membership and dynamic rules.

## Delivered

- Asset group API:
  - `GET /api/v1/asset-groups`
  - `POST /api/v1/asset-groups`
  - `GET /api/v1/asset-groups/{asset_group_id}`
- Static groups with explicit `asset_ids`.
- Dynamic groups using query fields:
  - `technology_type`
  - `environment`
  - `criticality`
  - `status`
  - `tags`
- Membership preview through API responses.
- Audit event for asset group creation.
- Validation for static and dynamic group payloads.
- Tests for static and dynamic membership.

## Acceptance criteria status

| Acceptance criteria | Status |
|---|---|
| Assets can be grouped by environment | Done |
| Assets can be grouped by technology | Done |
| Assets can be grouped by tags | Done |
| Static groups exist | Done |
| Dynamic group rules exist | Done |
| Group membership can be viewed | Done through API response |

## Remaining hardening

- Persist asset groups in PostgreSQL.
- Add asset group UI panel.
- Add update/delete lifecycle for groups.
- Add group rule preview before save.
- Add policy mapping in Sprint 10-12.
- Add object-level authorization for group visibility.
