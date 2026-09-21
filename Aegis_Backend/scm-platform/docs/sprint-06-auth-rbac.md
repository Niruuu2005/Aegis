# Sprint 6 - Authentication and RBAC

## Goal

Implement a foundation authentication service, default roles, permission checks, and protected API routes.

## Delivered

- Local login endpoint: `POST /api/v1/auth/login`.
- HMAC-signed bearer token issuing and verification using Node built-ins.
- Seeded foundation users for local development:
  - `security.admin`
  - `auditor`
  - `asset.owner`
- Default role-to-permission mapping aligned with the documentation pack.
- Route-level permission checks for:
  - `asset.read`
  - `asset.write`
  - `asset.decommission`
  - `audit.read`
- `FEATURE_AUTH_REQUIRED` switch for local smoke mode versus protected API mode.
- Tests for login, missing token, RBAC denial, and authorized asset creation.

## Local development credentials

These are local-only seed credentials:

| Username | Password | Role |
|---|---|---|
| `security.admin` | `ChangeMe123!` | Security Admin |
| `auditor` | `ChangeMe123!` | Auditor |
| `asset.owner` | `ChangeMe123!` | Asset Owner |

Do not use these credentials outside local development.

## Acceptance criteria status

| Acceptance criteria | Status |
|---|---|
| Users can authenticate locally | Done |
| Bearer token required when auth is enabled | Done |
| Users can access only allowed modules | Partially done: route-level permission checks are implemented for current asset/audit routes |
| Default roles exist | Done in memory and SQL seed migration |
| Permission checks exist | Done for implemented routes |

## Remaining hardening

- Replace in-memory users with PostgreSQL-backed user/role repositories.
- Add password reset/change flow or disable local auth when SSO is enabled.
- Add real JWT key rotation or opaque session tokens.
- Implement SAML/OIDC and MFA in later enterprise IAM sprint.
- Enforce object-level authorization once ownership/team models are persistent.
- Audit failed login attempts and rate-limit login.
