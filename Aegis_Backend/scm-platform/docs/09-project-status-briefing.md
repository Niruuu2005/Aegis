# Aegis SCM — Project Status Briefing

| Field | Value |
|---|---|
| **Product** | Aegis — Security Configuration & Compliance Platform |
| **Document type** | Company progress briefing |
| **Audience** | Leadership, product, engineering, security stakeholders |
| **Version** | 0.1.0 (P0 fixture MVP + P1 enterprise lab) |
| **Status date** | 11 September 2026 |
| **Overall status** | **Lab-complete / demo-ready** — not yet enterprise production-complete |

---

## 1. Executive summary

Aegis is an internal **Security Configuration Management (SCM)** platform. It checks enterprise systems against approved security baselines, records evidence-backed findings, manages risk exceptions, and produces compliance reports.

**Progress in one line:** The end-to-end compliance workflow is built, runnable, and test-proven in a **lab environment**. Real-world vendor integrations (Entra, Vault, ServiceNow, Splunk, etc.), UI polish to enterprise standard, and formal production assurance remain **future scope**.

| Milestone | Status |
|---|---|
| P0 — Fixture MVP (core compliance loop) | **Complete** |
| P1 — Enterprise lab adapters (live scan shape, ACL, SSO/MFA lab, integrations lab, hardening) | **Complete (lab-grade)** |
| P2 — Production vendors, scale, pen-test, enterprise UI | **Not started / planned** |

**Recommendation for the company:** Treat the current build as a **validated product foundation and demo/UAT vehicle**. Do not market or deploy it as a finished enterprise production platform until P2 items below are closed.

---

## 2. What is it?

### 2.1 Purpose

Aegis answers:

> “Are our servers configured the way security policy requires — and can we prove it?”

It is **not** a replacement for vulnerability scanning, antivirus/EDR, SIEM, or privileged access management. Its value is **configuration compliance, drift detection, exception governance, and audit evidence**.

### 2.2 Primary users

| Role | Responsibility in Aegis |
|---|---|
| Security Administrator | Policies, scans, global posture |
| Asset Owner | Owned assets, remediation, exception requests |
| Risk Approver | Approve/reject exceptions (segregation of duties) |
| Auditor | Read-only evidence, reports, audit history |

### 2.3 Core product loop

```text
Asset inventory
  → Policy & controls (published, immutable versions)
  → Scan (fixture demo, or live SSH / WinRM)
  → Evidence + findings (risk scored)
  → Exception workflow (request → approve → expire)
  → Reports & durable audit trail
```

---

## 3. How does it work?

### 3.1 Architecture (simplified)

| Layer | Components |
|---|---|
| **User interface** | React web app (`apps/web-ui`) — login, dashboard, assets, policies, scans, findings, exceptions, reports, audit |
| **API** | Node.js API server — auth, RBAC, object ACL, business rules |
| **Data** | PostgreSQL — assets, policies, jobs, findings, exceptions, audit, reports |
| **Workers** | Scanner, report, and integration workers poll Postgres job queues |
| **Plugins** | Fixture (demo), SSH Linux, WinRM Windows |
| **Lab adapters** | Vault file, lab OIDC/MFA, CMDB CSV, SIEM JSONL, stub tickets |

### 3.2 Technical flow (user → server check)

1. User authenticates in the UI (local JWT; optional lab SSO / MFA).
2. User creates a scan (assets + published policy). API checks permissions and queues jobs in Postgres.
3. Scanner worker claims a job, resolves credentials (lab vault today), and connects to the host (**SSH** or **WinRM** in live mode).
4. Plugin runs **read-only configuration checks**, collects evidence, compares to expected policy values.
5. Failures become **findings** with risk scores; owners remediate or request **exceptions**.
6. Report worker produces compliance output; audit events remain queryable.

Default Compose/CI mode uses **fixture scanning** (deterministic demo results without real VMs). Live SSH is available via an optional Compose profile; WinRM requires an external Windows host.

### 3.3 How to run (lab)

- Full stack: `docker compose -f deployments/docker/compose.yaml up --build`
- Automated proof: `npm test` (≈58 pass / 2 live-gated skipped) and `npm run demo:loop`
- UI: `http://localhost` · API: `http://localhost:8080`

---

## 4. What is working today?

### 4.1 Confirmed working (P0 + P1 lab)

| Capability | Notes |
|---|---|
| Asset & asset-group management | Create/list/update; ownership model |
| Policy lifecycle | Draft → publish; published versions immutable |
| Fixture scan loop | Demo/CI proven end-to-end |
| Live SSH scanning | Optional Compose `lab-linux` profile |
| Live WinRM plugin | Implemented; needs external Windows host (not in Compose) |
| Findings + risk scoring | Severity × asset criticality |
| Exceptions | Request, approve/reject, SoD, expiry, revoke |
| Object-level ACL | Owners scoped on assets/scans/exception lists (lab-hardened) |
| Auth | Local login, route RBAC, lab SSO + TOTP MFA adapters |
| CMDB / SIEM / tickets | Lab adapters (CSV/JSONL/stub IDs) — not real vendors |
| Scheduled reports | Queue + file generation + notification path (MailHog in lab) |
| Ops basics | Rate limits, `/metrics` + worker heartbeats, backup scripts, prod default-secret refuse |
| Quality gates | CI, unit/integration tests, `demo-loop` happy path |
| Web UI | Usable for lab demo of the full workflow |

### 4.2 Honest limitations (do not over-claim)

| Topic | Reality |
|---|---|
| Production IdP / Vault / ITSM / SIEM | **Lab mocks only** |
| Cold Compose dual-host SSH+WinRM | **Not claimed** — WinRM is external-only |
| UI polish | **Lab-usable**, not enterprise UX-complete (charts, a11y, pagination depth) |
| Scale | Not validated for 10k+ assets / multi-region |
| Formal assurance | No pen-test / DR drill / UAT sign-off package yet |

### 4.3 Progress snapshot

| Area | Progress |
|---|---|
| Core compliance workflow | **~100% of agreed P0 lab scope** |
| Enterprise *lab* packaging (P1) | **~Complete at lab grade** (~75–80% vs original “cold dual-host live” slogan after honesty adjustments) |
| Enterprise *production* readiness (P2) | **Early / not started** |
| Company-facing demo readiness | **Yes** |
| Customer production readiness | **No** |

---

## 5. Future scope (P2 and beyond)

### 5.1 Must-have before production pilot

1. **Identity:** Microsoft Entra ID / Okta + enterprise MFA / Conditional Access  
2. **Secrets:** HashiCorp Vault or Azure Key Vault (replace lab vault file)  
3. **Scanning:** Broader CIS control packs; hardened WinRM (Kerberos/cert); proven Linux + Windows fleets  
4. **Integrations:** ServiceNow/CMDB sync; Jira/ServiceNow tickets; Sentinel/Splunk (or chosen SIEM)  
5. **Evidence store:** Object storage + retention policy  
6. **Ops:** Multi-instance rate limits (e.g. Redis), alerting, backup/DR drill, security review  
7. **UI:** Production console quality (pagination everywhere, deep links, a11y, role-homed dashboards)

### 5.2 Should-have for GA

- Performance for large asset inventories  
- Playwright (or equivalent) browser E2E  
- Formal UAT sign-off and runbook handover  
- Stronger Windows onboarding automation for customers  

### 5.3 Explicitly out of current scope

- Replacing vulnerability management / EDR / full SIEM platforms  
- Automatic remediating of host configs (platform is primarily **detect & govern**, not auto-harden)  
- Claiming vendor parity with commercial ARCON-class products without validation against official vendor docs  

---

## 6. Risks & asks for the company

| Risk | Mitigation / ask |
|---|---|
| Stakeholders assume “lab-complete” = “production-ready” | Use this briefing; require P2 gate before prod |
| UI expectations exceed current polish | Fund a dedicated UI/UX rebuild sprint |
| Live Windows proof depends on lab hardware | Provide a Windows lab host or accept external-only WinRM |
| Integration choices undecided (ServiceNow vs Jira, etc.) | Product to lock vendor shortlist for P2 |

---

## 7. Suggested next decisions

1. **Accept** current build as **P0+P1 lab milestone complete**.  
2. **Authorize** a P2 roadmap with named vendors and a pilot date.  
3. **Fund** UI/UX productionization in parallel with connector work.  
4. **Schedule** a live demo for leadership using Compose (fixture) and optional live SSH profile.

---

## 8. References (internal)

| Document | Location |
|---|---|
| Product README | `scm-platform/README.md` |
| Deployment readiness | `scm-platform/docs/08-deployment-readiness.md` |
| P2 backlog | `scm-platform/docs/improvements_needed.md` |
| Executive analysis (original pack) | `scm-platform/docs/00-executive-analysis.md` |
| API contract | `scm-platform/docs/api/openapi.yaml` |

---

## 9. Bottom line

**Aegis SCM works today as a lab-proven compliance platform:** the business workflow from asset to report is real, automated tests pass, and the stack can be demonstrated to the company.

**It is not finished as an enterprise production product** until real identity, secrets, integrations, scale, assurance, and UI maturity land in P2.

*Prepared for internal company progress reporting. Not a customer-facing datasheet.*
