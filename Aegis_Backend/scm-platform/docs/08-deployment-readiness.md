# Deployment Readiness

## Status

**Lab-complete for P0+P1 (fixture cold Compose + optional live SSH profile). Not enterprise-complete.**

Cold Compose (default) runs Asset → Policy → Scan → Finding → Exception → Report with fixture scanning, object ACL (including exception **lists**), lab SSO/MFA, CMDB/SIEM/tickets, scheduled reports, rate limits, `/metrics` heartbeats, and CI backup smoke.

Live scanning honesty:

| Mode | How | What it proves |
|---|---|---|
| Fixture (default) | `docker compose up` | Full P0/P1 lab adapters without VMs |
| Live SSH | `--env-file deployments/docker/.env.live --profile live` | SSH against Compose `lab-linux` |
| Live WinRM | External `LAB_WIN_HOST` only | Not provided by Compose — no `lab-windows` service |

Production vendor wiring remains P2.

## Runnable now (lab)

| Capability | Status |
|---|---|
| API + Web UI | Ready for local/Compose demo |
| PostgreSQL persistence | Ready (migrations 0001–0009; fresh volume if older) |
| Auth + route RBAC + object ACL | Ready (assets/findings/exceptions/scans) |
| Lab SSO (`FEATURE_SSO`) + TOTP MFA flag | Ready (local login kept; `/auth/mfa/enroll`) |
| `/health/ready` | Postgres only; Redis not required |
| `/metrics` | Prometheus text + worker heartbeats |
| Job processing | Postgres `FOR UPDATE SKIP LOCKED` (scanner + report + integration_jobs) |
| Fixture scanner | Default Compose / CI |
| Live SSH lab host | Optional Compose profile `live` (`lab-linux`) |
| Live WinRM | External host via `LAB_WIN_HOST` only |
| Vault / CMDB / SIEM / tickets | Lab adapters |
| Report schedules + MailHog | Ready |
| Rate limits + prod secret refuse | Ready |
| Backup scripts + CI smoke | Ready |
| CI + `npm test` + `npm run demo:loop` | Ready |

## Redis

Compose ships Redis under profile `redis` only. **Jobs and readiness do not depend on it.**

## Remaining before enterprise production (P2)

| Area | Work |
|---|---|
| Scanner | Vendor vault, broader CIS packs, scale; Windows lab automation |
| IAM | Real Entra/Okta + enterprise MFA |
| Integrations | ServiceNow/Jira/Sentinel SDKs |
| Ops | DR drills, pen-test, gated `npm audit`, alerting |

## Minimum criteria for “lab deployment-ready” (met)

- [x] Migrations apply cleanly on fresh volume (0001–0009)
- [x] Data persists across restarts
- [x] Auth enforced; object ACL for Asset Owners (including exception lists); audit durable
- [x] Published policies immutable
- [x] Scanner jobs durable via Postgres poll; fixture CI green
- [x] Optional Compose live SSH profile; WinRM documented as external-only
- [x] Lab adapters for vault/CMDB/SIEM/tickets
- [x] Scheduled reports enqueue + notify
- [x] Rate limits + `/metrics` + prod default-secret refuse
- [x] Backup script documented; P0/P1 tests green in CI

**Lab-complete. Not enterprise-complete. Not cold dual-host WinRM.**
