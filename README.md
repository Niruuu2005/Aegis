# AEGIS — Security Configuration Management (SCM)

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![Backend Tests](https://img.shields.io/badge/Backend%20Tests-58%2F58%20Passed-emerald.svg)](docs/rule.md)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict%20Mode-blue.svg)](Aegis_Frontend/)
[![Node.js](https://img.shields.io/badge/Node.js-v20%2B-green.svg)](Aegis_Backend/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-v16-blue.svg)](deployments/database/)
[![Parity status](https://img.shields.io/badge/Parity-scoped%20and%20qualified-indigo.svg)](docs/brd.md)

> 📘 **Microservices Architecture Baseline (Active)**: Review the newly restructured backend architecture suite: **[Project Overview](docs/project.md)** • **[BRD](docs/brd.md)** • **[SRS](docs/srs.md)** • **[Microservices Blueprint](docs/microservices.md)** • **[Frontend Architecture](docs/frontend.md)** • **[Agent Protocol](docs/agent.md)** • **[Decision Log](docs/decision.md)** • **[Flow Rules](docs/rule.md)**.

**AEGIS** is an open-source **Security Configuration Management (SCM)** platform modeled on publicly documented enterprise SCM capabilities. It is independently engineered; it is not a source clone or a claim of commercial ARCON SCM equivalence.

AEGIS continuously assesses enterprise infrastructure against approved security baselines, detects real-time configuration drift, automatically dispatches push-remediation playbooks (Ansible / Shell / PowerShell), and provides multi-framework regulatory crosswalks across **CIS Controls**, **NIST SP 800-53**, **PCI-DSS**, and **ISO/IEC 27001**.

---

## 🚀 Key Pillars & ARCON SCM Parity

```
+----------------------------------------------------------------------------------------------------+
|                                      AEGIS Web Console (React 18)                                  |
|   +--------------------------+  +--------------------------+  +--------------------------------+   |
|   |   Configuration Drift    |  |  Multi-Framework Matrix  |  |    Automated Push Remediation  |   |
|   |   - Drift Velocity (%/wk)|  |  - CIS Controls v8       |  |    - Ansible Playbooks (YAML)  |   |
|   |   - Baseline Diff Drawer |  |  - NIST SP 800-53 Rev 5  |  |    - POSIX Shell & PowerShell  |   |
|   |   - 1-Click Realignment  |  |  - PCI-DSS 4.0 & ISO27001|  |    - Dry-Run Execution Mode    |   |
|   +--------------------------+  +--------------------------+  +--------------------------------+   |
+-------------------------------------------------+--------------------------------------------------+
                                                  | REST API / JSON
                                                  v
+----------------------------------------------------------------------------------------------------+
|                                       Core API Server (Node.js)                                    |
|   - Authentication & MFA (TOTP)                 - Asset Inventory & Criticality Scoping            |
|   - Policy Versioning & CIS Benchmarks          - Risk Exceptions with Segregation of Duties (SoD) |
|   - Continuous Drift Calculation Engine         - Dynamic Regulatory Crosswalk Engine              |
+-------------------------------------------------+--------------------------------------------------+
                                                  |
                        +-------------------------+-------------------------+
                        |                                                   |
                        v                                                   v
+-----------------------------------------------+   +-----------------------------------------------+
|           PostgreSQL Database (v16)           |   |             Asynchronous Workers              |
| - Policies & Versioned Controls               |   | - Scanner Worker: SSH, WinRM, Fixtures        |
| - 26 Framework Mappings (CIS/NIST/PCI/ISO)    |   | - Report Worker: Cryptographic PDF Attestations|
| - Tamper-evident Append-only Audit Log        |   | - Remediation Dispatcher: Target Node Push    |
+-----------------------------------------------+   +-----------------------------------------------+
```

### 1. Enterprise Benchmark Libraries
- Pre-loaded with complete industry benchmarks in [`deployments/database/migrations/0013_arcon_benchmark_libraries.sql`](Aegis_Backend/scm-platform/deployments/database/migrations/0013_arcon_benchmark_libraries.sql):
  - **CIS Linux Server Benchmark L1/L2**: SSH hardening (root/password login disabled), shadow file permissions, firewall enforcement, and `auditd` event logging.
  - **CIS Microsoft Windows Server 2019/2022**: RDP Network Level Authentication (NLA) and SMBv1 protocol deprecation.
  - **CIS PostgreSQL Database Benchmark**: SSL/TLS encryption enforcement and connection logging.

### 2. Automated Push Remediation Engine
- Directly generates and dispatches remediation playbooks:
  - **Ansible Playbooks (`.yml`)**: Fully structured tasks with pre-flight checks and rollback directives.
  - **POSIX Shell Scripts (`.sh`)**: Hardened Bash scripts with `set -euo pipefail`.
  - **PowerShell Scripts (`.ps1`)**: Native cmdlets for Windows Server targets.
- **Dry-Run Safety Mode**: Allows security administrators to test and preview changes without modifying endpoint state.
- Automatically transitions findings to `fixed_pending_validation` upon successful return code 0.

### 3. Continuous Configuration Drift Engine
- Monitors baseline degradation and configuration entropy across servers, databases, and container nodes.
- Computes **System Drift Rate** and **Drift Velocity (%/week)**.
- Renders an interactive side-by-side **Baseline Deviation Diff Drawer** showing expected approved values vs. detected active drift.
- Features a single-click **"Re-align to Baseline"** action to bulk-dispatch fixes.

### 4. Multi-Framework Compliance Matrix (Crosswalk Engine)
- Maps 26 technical controls simultaneously across:
  - **CIS Controls v8**
  - **NIST SP 800-53 Rev 5**
  - **PCI-DSS 4.0**
  - **ISO/IEC 27001:2022**
- Provides live compliance percentages, passed/failed control tallies, and one-click **CSV Certification Export** for external audit reviews.

### 5. Segregation of Duties (SoD) & Exception Lifecycle
- Asset Owners can request operational risk exceptions with business justifications and compensating controls.
- Dedicated Risk Approvers review and approve/reject requests.
- Strict Segregation of Duties (SoD) prevents Asset Owners from approving their own exceptions.

---

## 📁 Repository Structure

```
Aegis SCM/
├── docs/                                 # Lean, authoritative documentation suite
│   ├── project.md                        # Master Project Overview, Scope & Roadmap
│   ├── brd.md                            # Business Requirements & 12-Dimension Comparison
│   ├── srs.md                            # Software Requirements, APIs & Data Dictionary
│   ├── microservices.md                  # Microservices Blueprint, Migrations & Execution Plane
│   ├── frontend.md                       # Frontend Architecture & Console Reference
│   ├── agent.md                          # AI Agent Operating Protocol & Persona
│   ├── decision.md                       # Active Decision Log (ADRs) & Session Handoffs
│   ├── rule.md                           # Flow Rules & Architectural Guardrails
│   ├── README.md                         # Documentation index & navigation
│   └── diagrams/                         # Architecture topology & ERD models
├── Aegis_Backend/                        # Backend platform (scm-platform)
│   └── scm-platform/
│       ├── apps/
│       │   ├── api-server/               # Express REST API (port 8081)
│       │   ├── scanner-worker/           # Asynchronous scanning daemon
│       │   └── report-worker/            # PDF report generator daemon
│       ├── packages/
│       │   └── scanner-plugins/          # SSH, WinRM, Fixture, and Remediation engines
│       ├── deployments/
│       │   ├── database/migrations/      # Migrations 0001 - 0013
│       │   └── docker/                   # Docker Compose manifests
│       └── tests/                        # Unit and integration test suites
├── Aegis_Frontend/                       # React 18 + Vite Web Console (port 3000)
│   └── src/
│       ├── components/pages/             # ComplianceMatrix, DriftMonitoring, Findings, etc.
│       ├── context/                      # AuthContext, ThemeContext, ToastContext
│       └── services/                     # API client layer
└── README.md                             # Root project README (this document)
```

---

## ⚡ Quick Start & Installation

### Prerequisites
- **Node.js**: v20.x or higher
- **Docker & Docker Compose**: For PostgreSQL datastore
- **Git**

---

### Step 1: Start the Database

```bash
cd "Aegis_Backend/scm-platform"
# Starts PostgreSQL 16 on host port 5433 (avoiding conflicts with default 5432)
docker compose -f deployments/docker/compose.yaml up -d postgres
```

### Step 2: Configure & Start Backend API Server

```bash
cd "Aegis_Backend/scm-platform"
npm install

# Apply database migrations
node -r ./scripts/load-env.js -e "const { Pool } = require('pg'); const fs = require('fs'); const pool = new Pool({ connectionString: process.env.DATABASE_URL }); const sql = fs.readFileSync('deployments/database/migrations/0013_arcon_benchmark_libraries.sql', 'utf8'); pool.query(sql).then(() => { console.log('Migrations applied'); pool.end(); });"

# Start the API server on port 8081
npm run start:api
```

*(Optional) In separate terminals, launch the worker daemons:*
```bash
npm run start:scanner   # Scanner Worker Daemon
npm run start:report    # Report Worker Daemon
```

### Step 3: Configure & Start the Frontend Web Console

```bash
cd "Aegis_Frontend"
npm install

# Start Vite dev server on port 3000
npm run dev
```

Navigate to: **`http://localhost:3000`**

---

## 🔐 Default Personas & Credentials

| Role | Username | Password | Purpose |
| :--- | :--- | :--- | :--- |
| **Security Admin** | `security.admin` | `ChangeMe123!` | Full administrative access: drift monitoring, remediation, policies |
| **Asset Owner** | `asset.owner` | `ChangeMe123!` | Manages assigned hosts, requests risk exceptions |
| **Risk Approver** | `risk.approver` | `ChangeMe123!` | Segregation of Duties: approves or rejects exception requests |
| **Compliance Auditor** | `auditor` | `ChangeMe123!` | Read-only compliance attestation, audit logs, and PDF export |

*Tip: Use the persona switcher in the application TopBar to switch between roles on the fly without re-logging.*

---

## 🧪 Verification & Automated Testing

### Backend Unit & Integration Test Suite
```bash
cd "Aegis_Backend/scm-platform"
npm test
```
**Results**: `58 passed, 0 failed, 2 skipped` across 60 tests (~42s).

### Foundation Invariant Validation
```bash
cd "Aegis_Backend/scm-platform"
npm run validate
```
**Results**: `foundation validation passed`.

### Frontend Production Build
```bash
cd "Aegis_Frontend"
npm run build
```
**Results**: `✓ built in ~7.2s` (2,285 modules transformed cleanly with 0 errors).

---

## 📖 In-Depth Documentation

For full details, please refer to the documentation suite in [`docs/`](docs/):
- 📕 **[Technical Architecture & Functionality Comparison](docs/AEGIS_Technical_Architecture_and_Comparison.md)**: Deep dive into the end-to-end architecture, Mermaid topology & ERD diagrams, cryptographic attestation, drift math, dual-mode design tokens, and a 12-dimension commercial SCM comparison matrix.
- 📘 [Comparative Analysis: AEGIS vs. ARCON SCM](docs/arcon_scm_vs_aegis_comparative_analysis.md)
- 📙 [ARCON Overview & ARCON SCM Deep Dive](docs/arcon_overview_and_scm_details.md)
- 📗 [AEGIS Implementation Progress Report](docs/aegis_implementation_progress.md)
- 💻 [Backend Architecture](docs/backend/backend_architecture.md) & [REST API Reference](docs/backend/api_reference.md)
- 🎨 [Frontend Architecture](docs/frontend/frontend_architecture.md) & [Design System](docs/frontend/design_system.md)

---

## 📄 License

This project is licensed under the Apache 2.0 License. See the [LICENSE](LICENSE) file for details.
