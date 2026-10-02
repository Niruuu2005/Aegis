# AEGIS SCM — Frontend Architecture & Console Reference

> **Document Status:** Reference Architecture  
> **Application:** AEGIS Web Console (`Aegis_Frontend`)  
> **Stack:** React 18, TypeScript, Vite, TailwindCSS, Recharts  

---

## 1. Technical Architecture & Design System

The **AEGIS Web Console** is an enterprise single-page application engineered with **React 18** and **TypeScript** (Strict Mode) on **Vite**, adhering to a Swiss-editorial / Linear design system.

### Core Stack
| Component | Technology | Rationale |
| :--- | :--- | :--- |
| **Framework** | React 18 + Vite | Sub-second HMR, optimized production builds (~7s for 2,280+ modules). |
| **Language** | TypeScript | Strict compile-time typing across all API payloads and UI props. |
| **Design System** | Swiss-Editorial Tokens | Curated dark-mode palette (`--bg`, `--surface`, `--line`, `--accent`, `--critical`, `--ok`). Zero generic colors. |
| **Data Visualization** | Recharts | Smooth area curves, gradient fills, and responsive containers for compliance scores and drift velocity. |
| **Icons** | Lucide React | Lightweight, consistent editorial iconography. |
| **State & Context** | React Context API | `AuthContext` (RBAC & persona switching), `ThemeContext`, `ToastContext`. |

---

## 2. Directory Layout

```text
Aegis_Frontend/src/
├── components/
│   ├── common/             # Reusable primitives (Badge, Drawer, Modal, CommandPalette, StatCard)
│   ├── layout/             # TopBar, Sidebar, PersonaSwitcher, Breadcrumbs
│   └── pages/              # 11 Core Enterprise Console Views:
│       ├── DashboardPage.tsx
│       ├── ComplianceMatrixPage.tsx    # Multi-framework crosswalk (CIS, NIST, PCI, ISO)
│       ├── DriftMonitoringPage.tsx     # Baseline deviation diffs & velocity
│       ├── FindingsPage.tsx            # Finding triage & push remediation dispatch
│       ├── AssetsPage.tsx              # Target asset inventory & criticality
│       ├── AssetGroupsPage.tsx         # Static & dynamic target collections
│       ├── PoliciesPage.tsx            # Immutable policy & control editor
│       ├── ScansPage.tsx               # Scan job history & execution triggers
│       ├── ExceptionsPage.tsx          # SoD risk waivers & approvals
│       ├── ReportsPage.tsx             # PDF/CSV audit attestation exports
│       ├── AuditLogPage.tsx            # Append-only tamper-evident audit ledger
│       └── LoginPage.tsx               # Bearer JWT & TOTP authentication
├── context/                # AuthContext, ThemeContext, ToastContext
├── services/               # API service client (api.ts) interfacing with API Gateway
└── types/                  # Domain TypeScript interfaces (index.ts)
```

---

## 3. Core Console Views & Capabilities

### 3.1 Multi-Framework Compliance Matrix (`ComplianceMatrixPage`)
- Live compliance tracking across **CIS Controls v8**, **NIST SP 800-53 Rev 5**, **PCI-DSS 4.0**, and **ISO/IEC 27001:2022**.
- Visual framework cards showing compliance percentages, passed/failed control tallies, and progress rings.
- Filterable control mapping table showing mapping strength (`direct`, `partial`, `related`), control codes, and audit status.
- One-click **Export Compliance Matrix (CSV)** for external regulatory examinations.

### 3.2 Continuous Configuration Drift Monitoring (`DriftMonitoringPage`)
- Organization-wide drift overview: System Drift Rate %, Monitored Assets, Drifted Endpoints, and Weekly Drift Velocity.
- Top Drifted Assets table with severity tags and deep-dive drawer.
- **Baseline Deviation Diff Drawer**: Interactive side-by-side view comparing approved expected values vs. active drifted state on managed hosts.
- One-click **"Re-align to Baseline"** action to trigger bulk push remediation.

### 3.3 Findings & Push Remediation (`FindingsPage`)
- Interactive finding triage with filters for Severity (`Critical`, `High`, `Medium`, `Low`) and Status (`Open`, `In Review`, `Fixed Pending Validation`, `Closed`).
- **Remediation Script Drawer**: Renders dynamically generated **Ansible Playbook (YAML)**, **POSIX Shell**, or **PowerShell** fix code.
- **Dry-Run Mode**: Allows operators to simulate remediation execution without altering host parameters.
- Direct push execution dispatch with live return-code and terminal stdout display.

### 3.4 Risk Exceptions & Segregation of Duties (`ExceptionsPage`)
- Asset custodians submit waiver requests with required business justification, compensating controls, and expiry date.
- Dedicated Risk Approver persona view.
- Mathematical Segregation of Duties: Asset owners are programmatically blocked from approving waivers for their own systems.

---

## 4. API Client Integration & Resilience

The frontend connects to the backend API Gateway at `http://localhost:8081/api/v1` (configured via `VITE_API_URL`):
- All requests automatically attach the `Authorization: Bearer <token>` header and a unique `X-Correlation-ID`.
- RFC 7807 error responses are mapped directly to user-facing Toast notifications.
- The client incorporates resilient fallback simulation for isolated offline demonstrations and UI unit testing.
