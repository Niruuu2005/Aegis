# Aegis SCM

**Security Configuration & Compliance Management platform** (lab-complete for P0 + P1).

Aegis checks enterprise assets against approved security baselines, records evidence-backed findings, manages risk exceptions (with segregation of duties), and produces compliance reports.

```text
Asset → Policy/Controls → Scan → Findings → Exception → Report / Audit
```

| Status | Meaning |
|---|---|
| **Lab-complete** | Core workflow runnable, tested, and demo-ready |
| **Not enterprise-complete** | Real Entra / Vault / ServiceNow / Splunk and production assurance are P2 |

---

## Repository layout

| Path | Contents |
|---|---|
| [`scm-platform/`](scm-platform/) | **Main application** — API, workers, web UI, Compose, migrations, tests |
| [`arcon_scm_docs/`](arcon_scm_docs/) | Source documentation pack (requirements / architecture reference) |
| [`scm-platform/docs/09-project-status-briefing.md`](scm-platform/docs/09-project-status-briefing.md) | Company progress briefing (Markdown) |
| [`scm-platform/docs/Aegis-SCM-Project-Status-Briefing.pdf`](scm-platform/docs/Aegis-SCM-Project-Status-Briefing.pdf) | Company progress briefing (PDF) |

Day-to-day development happens under **`scm-platform/`**. See that folder’s [README](scm-platform/README.md) for full setup, flags, and troubleshooting.

---

## Quick start

```bash
cd scm-platform
docker compose -f deployments/docker/compose.yaml up --build
```

- UI: http://localhost  
- API: http://localhost:8080  
- Seeded login: `security.admin` / `ChangeMe123!` (also `asset.owner`, `risk.approver`, `auditor`)

Default scanner mode is **fixture** (demo/CI). Optional live SSH:

```bash
docker compose -f deployments/docker/compose.yaml \
  --env-file deployments/docker/.env.live \
  --profile live up --build
```

---

## Verify

```bash
cd scm-platform
cp .env.example .env
# If host :5432 is taken by another Postgres, set:
# DATABASE_URL=postgres://scm:scm@localhost:5433/scm
npm install
npm test
npm run demo:loop
```

Compose publishes Postgres on host port **5433** to avoid clashes with other local stacks.

---

## What’s in / what’s next

**Working now (lab):** assets, policies, fixture + optional live SSH scans, findings, exceptions (SoD), reports, lab SSO/MFA, CMDB/SIEM/ticket adapters, ACL, metrics, CI.

**Next (P2):** production IdP & vault, real ITSM/SIEM connectors, broader CIS coverage, enterprise UI polish, scale, pen-test / DR.

Details: [`scm-platform/docs/improvements_needed.md`](scm-platform/docs/improvements_needed.md) · [`scm-platform/docs/08-deployment-readiness.md`](scm-platform/docs/08-deployment-readiness.md)

---

## License / notice

Internal project materials. Lab credentials in docs and seed data are for **local development only** — change before any shared or production use.
