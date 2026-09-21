# AEGIS Backend Architecture

The **AEGIS Backend** is an enterprise-grade Security Configuration Management (SCM) core platform engineered in Node.js (v20+) and PostgreSQL (v16). It powers continuous security baseline compliance, automated scanning, real-time configuration drift detection, multi-framework compliance crosswalks, and push-based remediation playbooks.

---

## 1. High-Level System Architecture

```
                                  +------------------------------------+
                                  |     AEGIS Web Console (Frontend)   |
                                  |     React 18 + TypeScript + Vite   |
                                  +-----------------+------------------+
                                                    |
                                                    | REST API / JSON (Bearer JWT)
                                                    v
+-------------------------------------------------------------------------------------------------------+
|                                    API Server (apps/api-server)                                       |
|                                                                                                       |
|   +-------------------+  +-------------------+  +-------------------+  +--------------------------+   |
|   |  Auth & RBAC      |  |  Asset Inventory  |  |  Policy Manager   |  |  Scan Coordinator        |   |
|   |  - JWT + MFA      |  |  - Host / DB / K8s|  |  - CIS Baselines  |  |  - Job Dispatcher        |   |
|   |  - Segregation    |  |  - Tags / Critical|  |  - Versioning     |  |  - Cron Scheduler        |   |
|   +-------------------+  +-------------------+  +-------------------+  +--------------------------+   |
|   +-------------------+  +-------------------+  +-------------------+  +--------------------------+   |
|   |  Findings & Triage|  |  Exception Engine |  |  Drift Engine     |  |  Compliance Matrix       |   |
|   |  - Life-cycle     |  |  - SoD Approvals  |  |  - Baseline Diffs |  |  - CIS / NIST / PCI-DSS  |   |
|   |  - SLA Scoring    |  |  - Revocation     |  |  - Drift Velocity |  |  - ISO 27001 Crosswalk   |   |
|   +-------------------+  +-------------------+  +-------------------+  +--------------------------+   |
|   +-----------------------------------------------------------------------------------------------+   |
|   |  Remediation Engine (packages/scanner-plugins/remediation.js)                                 |   |
|   |  - Ansible Playbook Generator  |  POSIX Shell Script Generator  |  PowerShell Generator       |   |
|   |  - Dry-Run Execution Simulator |  Live SSH / WinRM Push Dispatcher                            |   |
|   +-----------------------------------------------------------------------------------------------+   |
+---------------------------------------------------+---------------------------------------------------+
                                                    |
                         +--------------------------+--------------------------+
                         |                                                     |
                         v                                                     v
+-----------------------------------------------+     +-----------------------------------------------+
|         PostgreSQL Database (v16)             |     |              Asynchronous Workers             |
|                                               |     |                                               |
|  - policies & policy_versions                 |     |  - Scanner Worker (apps/scanner-worker)       |
|  - controls & framework_mappings (26 maps)    |     |    * Evaluates CIS rules against target hosts |
|  - assets & asset_groups                      |     |    * SSH / WinRM / Fixture adapters           |
|  - scan_jobs & scan_results                   |     |    * Emits findings with evidence hashes      |
|  - findings & exception_requests              |     |                                               |
|  - exception_approvals (SoD)                  |     |  - Report Worker (apps/report-worker)         |
|  - audit_events (immutable change log)        |     |    * Asynchronous PDF report generation       |
|  - baseline_snapshots & drift_events          |     |    * Executive compliance summaries           |
+-----------------------------------------------+     +-----------------------------------------------+
```

---

## 2. Core Modules & Directory Layout

The backend platform is organized as a modular monorepo inside `Aegis_Backend/scm-platform`:

| Module Path | Role & Responsibilities |
| :--- | :--- |
| `apps/api-server/` | Main HTTP/REST service listening on port `8081`. Handles routing, middleware, authentication, RBAC, input validation, dynamic query construction, and REST APIs. |
| `apps/api-server/src/drift.js` | Continuous configuration drift detection engine. Computes baseline discrepancies, system drift score, drift velocity, and per-asset diffs. |
| `apps/api-server/src/compliance-frameworks.js` | Multi-framework compliance matrix engine. Crosswalks active technical controls against CIS Controls v8, NIST SP 800-53 Rev 5, PCI-DSS 4.0, and ISO/IEC 27001:2022. |
| `apps/scanner-worker/` | Asynchronous worker process polling queued scan jobs from `scan_jobs`, executing collectors, evaluating control logic, and recording findings. |
| `apps/report-worker/` | Asynchronous worker generating cryptographically attested PDF compliance reports via PDFKit. |
| `packages/scanner-plugins/` | Transport and evaluation plugins: `fixture-linux.js`, `ssh-linux.js`, `winrm-windows.js`, and `remediation.js`. |
| `packages/scanner-plugins/remediation.js` | Automated push remediation engine generating Ansible playbooks, shell scripts, and executing dry-run or live push remediations. |
| `deployments/database/migrations/` | Numbered SQL migration files (`0001` through `0013`) governing schema definition, reference data, and enterprise benchmark libraries. |

---

## 3. Security & Access Control Model

AEGIS implements enterprise-grade Role-Based Access Control (RBAC) with Segregation of Duties (SoD):

### Default Personas & Roles

1. **Security Admin (`security.admin`)**:
   - Full read/write access across policies, assets, scans, findings, remediation execution, drift monitoring, and compliance matrices.
2. **Asset Owner (`asset.owner`)**:
   - Scoped strictly to owned or fallback assets. Can view findings on their assets and request operational risk exceptions. Cannot approve their own exception requests.
3. **Risk Approver (`risk.approver`)**:
   - Segregation of Duties (SoD) gatekeeper. Can review, approve, or reject exception requests. Cannot create exception requests for assets they own.
4. **Compliance Auditor (`auditor`)**:
   - Read-only access across all inventory, findings, audit trails, and compliance reports. Forbidden from modifying policies or triggering scans.

---

## 4. Key Background Daemons & Workers

- **API Server Daemon**: Listens on `http://localhost:8081` (configured via `PORT=8081`).
- **Scanner Worker Daemon**: Runs `apps/scanner-worker/index.js`, reporting heartbeats to `worker_heartbeats` table and processing queued scans.
- **Report Worker Daemon**: Runs `apps/report-worker/index.js`, rendering PDF reports for executive compliance sign-off.
