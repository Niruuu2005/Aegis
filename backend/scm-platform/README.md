# Aegis — Security Configuration & Compliance Platform

**P0 fixture MVP + P1 enterprise lab stack.**

Aegis is a PostgreSQL-backed Security Configuration Management (SCM) platform. The P0 compliance loop remains demo-proven:

```text
Asset → Policy/Controls → Scan (fixture plugins) → Findings → Exception (SoD + expiry + revoke) → Report
```

P1 adds **lab-grade** live-scan plugins, object ACL, SSO/MFA adapters, CMDB/SIEM/ticket adapters, scheduled report delivery, and production hardening — with **mock/lab implementations** (no Entra / Key Vault / ServiceNow required).

## Explicitly later (P2)

- Real vendor connectors (Entra, HashiCorp/Azure Key Vault, ServiceNow/Jira, Sentinel/Splunk)
- 10k-asset scale tuning
- Pen-test / formal UAT sign-off

## Stack

| Component | Path |
|---|---|
| API server | `apps/api-server` |
| Web UI | `apps/web-ui` |
| Scanner worker | `apps/scanner-worker` |
| Report worker | `apps/report-worker` |
| Integration worker | `apps/integration-worker` |
| Lab adapters | `packages/integrations` (`vault`, `idp`, `cmdb`, `siem`, `tickets`) |
| Scanner plugins | `packages/scanner-plugins` (`fixture-linux`, `ssh-linux`, `winrm-windows`) |
| Schema + seeds | `deployments/database/migrations` (0001–0009) |
| Compose | `deployments/docker/compose.yaml` |

## Prerequisites

- Node.js 20+
- PostgreSQL 16 (or Docker Compose)
- Optional Redis (`--profile redis`; unused by jobs)
- Optional MailHog (notifications / scheduled reports)
- Optional Compose `--profile live` for SSH lab host; external Windows host for WinRM

## Quick start (Compose — fixture, default)

```bash
cd scm-platform
docker compose -f deployments/docker/compose.yaml up --build
```

Default stack uses **`SCANNER_MODE=fixture`**. Migrations 0001–0009 mount into Postgres init. **Fresh volume required** if the DB was created before newer migrations.

- UI: http://localhost
- API: http://localhost:8081
- Metrics: http://localhost:8081/metrics
- MailHog: http://localhost:8025
- Postgres (host): `localhost:5433` (`scm` / `scm` / `scm`)

### Live SSH against Compose `lab-linux` (optional)

Cold Compose does **not** claim dual-host WinRM. SSH live is opt-in:

```bash
docker compose -f deployments/docker/compose.yaml \
  --env-file deployments/docker/.env.live \
  --profile live up --build
```

This starts `lab-linux` (OpenSSH, user `scan` / `ChangeMeLab!`, port **2222**) and sets `SCANNER_MODE=live` + `LAB_LINUX_HOST=lab-linux`. Vault entry `lab-linux-01` in `data/vault-lab.json` matches.

**WinRM** still needs an external Windows lab: set `LAB_WIN_HOST` (and optional `LAB_WIN_WINRM_PORT`). There is **no** `lab-windows` Compose service.

Seeded login (password `ChangeMe123!`):

| User | Role |
|---|---|
| `security.admin` | Security Admin |
| `asset.owner` | Asset Owner (row-scoped to owned assets) |
| `risk.approver` | Risk Approver |
| `auditor` | Auditor (read-only; no Create buttons) |

### P1 lab flags (Compose defaults)

| Flag | Default in Compose | Notes |
|---|---|---|
| `SCANNER_MODE` | `fixture` | `live` via `.env.live` + `--profile live` |
| `FEATURE_SSO` | `true` | Login → Continue with SSO (lab OIDC) |
| `FEATURE_MFA_REQUIRED_FOR_PRIVILEGED` | `false` | When `true`, TOTP required for Security Admin / Risk Approver |
| Lab TOTP secret | `JBSWY3DPEHPK3PXP` | Documented seed for `security.admin` / `risk.approver` |

Auth is **required** in Compose (`FEATURE_AUTH_REQUIRED=true`).

## Local API without Docker UI

Compose publishes Postgres on **host port 5433** (`5433:5432`) so it does not clash with other stacks on `:5432`.

```bash
# apply migrations to local Postgres (host port from Compose / scm-p0-pg)
export PGPASSWORD=scm
for f in deployments/database/migrations/*.sql; do psql -h localhost -p 5433 -U scm -d scm -f "$f"; done

cp .env.example .env
# If :5432 is taken by another Postgres, set:
# DATABASE_URL=postgres://scm:scm@localhost:5433/scm
npm install
npm test
npm run demo:loop
npm run start:api

# workers (separate terminals)
npm run start:scanner
npm run start:report
npm run start:integration

# UI
cd apps/web-ui && npm install && npm run dev
```

`npm` scripts load `.env` via `scripts/load-env.js` (does not override vars already set in the shell / CI).

The Compose web UI proxies `/api` to the internal `api:8080` service. Direct host API access is available at `http://localhost:8081`.

## What works

### P0 (sealed)

- Local JWT auth + route RBAC; UI permission gates
- Assets, policies, fixture scans, findings, exceptions (SoD + revoke + expiry), reports
- `/health/ready` = Postgres only

### P1 (lab)

- Live plugin contracts `ssh-linux` / `winrm-windows` (WinRM over HTTP WS-Man; optional `WINRM_VIA_SSH`) + vault adapter; CI stays on `SCANNER_MODE=fixture`
- Compose `--profile live` + `.env.live` for turnkey SSH against `lab-linux`; WinRM = external `LAB_WIN_HOST` only
- Seeded live policies (migration 0009); `LAB_*` overrides lab asset IPs when `SCANNER_MODE=live`
- Object-level ACL on assets/findings/exceptions list + scan create / exception create-review
- Lab OIDC SSO + TOTP MFA enroll (`/auth/mfa/enroll`, secrets AES-GCM) + challenge when flag on
- CMDB CSV/JSON import, SIEM via integration_jobs queue + JSONL, stub tickets (`LAB-NNNN`)
- Report schedules API/UI + worker delivery (`notification_events` + file on disk → MailHog via notify drain)
- Login/write rate limits, `GET /metrics` (queue depth + worker heartbeats), prod refuse of default secrets, backup scripts + CI smoke
- `LIVE_SCAN=1` gated SSH (and WinRM when `LAB_WIN_HOST` set) integration tests — skipped in default CI

## Tests

```bash
npm test
npm run demo:loop
# optional live SSH (compose lab-linux or any reachable host)
LIVE_SCAN=1 SCANNER_MODE=live LAB_LINUX_HOST=127.0.0.1 LAB_LINUX_SSH_PORT=2222 \
  npm test -- --test-name-pattern=LIVE_SCAN
# optional live WinRM (external Windows only)
LIVE_SCAN=1 SCANNER_MODE=live LAB_WIN_HOST=10.10.20.12 \
  npm test -- --test-name-pattern=winrm
```

Requires migrated Postgres and `DATABASE_URL`. CI applies all SQL migrations then runs `npm test`.

### Troubleshooting: `password authentication failed for user "scm"` (28P01)

| Check | Fix |
|---|---|
| `docker ps` shows another Postgres on **5432** | Point `.env` at SCM DB: `DATABASE_URL=postgres://scm:scm@localhost:5433/scm` |
| No SCM Postgres | `docker compose -f deployments/docker/compose.yaml up -d postgres` (host **5433**) |
| Shell still has old `DATABASE_URL` | Unset it so `.env` loads, or export the correct URL |

DB-backed suites run a one-shot preflight (`tests/helpers/db-preflight.js`) so auth failures fail once with this hint instead of cascading.

## Configuration

See `.env.example` and `deployments/docker/.env.live` for P1 flags.

**Lab-complete for P0+P1. Not enterprise-complete. Cold Compose dual-host WinRM is not claimed.**
