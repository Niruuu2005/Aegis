# AEGIS SCM — Comprehensive Technical Architecture & Functionality Comparison

> **Document Type**: Technical Specification, Architectural Blueprint, and Capability Comparison  
> **Platform Version**: AEGIS Enterprise Core v2.4 (React 18 / Node.js 20+ / PostgreSQL 16)  
> **Status**: Comprehensive Engineering Reference  

---

## Executive Technical Summary

**AEGIS** is an open-source, enterprise-grade **Security Configuration Management (SCM)** platform engineered to provide continuous security baseline enforcement, automated agentless host and cluster scanning, real-time configuration drift surveillance, push-based automated remediation, and multi-framework regulatory compliance crosswalks.

The platform is designed around four foundational architectural pillars:
1. **Zero-Trust Baseline Enforcement**: Continuous verification of infrastructure targets against versioned, immutable benchmark libraries derived from CIS Benchmarks, NIST SP 800-53, PCI-DSS 4.0, and ISO/IEC 27001.
2. **Automated Push Remediation**: Dynamic generation and dispatch of syntax-validated remediation playbooks across Ansible, POSIX Bash, and PowerShell with pre-flight dry-run simulation.
3. **Entropy & Configuration Drift Engine**: Continuous calculation of configuration deviation against approved baseline snapshots, tracking drift velocity per week and offering single-click realignments.
4. **Segregation of Duties (SoD) Governance**: Multi-tier operational risk exception lifecycle that mathematically and policy-wise prevents asset owners from approving waivers for their own systems.

```
+----------------------------------------------------------------------------------------------------+
|                                      AEGIS ARCHITECTURAL TOPOLOGY                                  |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|    +------------------------------------------------------------------------------------------+    |
|    |                             AEGIS Web Console (React 18 SPA)                             |    |
|    |  - Dual-Mode Design System (Obsidian Dark / Slate-50 Light)                               |    |
|    |  - Real-time Recharts Telemetry | Linear-Style Command Palette (Cmd+K) | Slide-out Drawers  |    |
|    +--------------------------------------------+---------------------------------------------+    |
|                                                 | REST / JSON (Bearer JWT + MFA TOTP)              |
|                                                 v                                                  |
|    +------------------------------------------------------------------------------------------+    |
|    |                          Core API Server Gateway (Node.js 20+)                           |    |
|    |  +--------------------+  +--------------------+  +--------------------+  +--------------------+  |
|    |  |  Auth & RBAC Engine|  |  Policy Versioning |  |  Scan Coordinator  |  |  Drift Calculation |  |
|    |  +--------------------+  +--------------------+  +--------------------+  +--------------------+  |
|    |  +--------------------+  +--------------------+  +--------------------+  +--------------------+  |
|    |  |  Finding Lifecycle |  |  SoD Exceptions    |  |  Compliance Matrix |  |  Remediation Engine|  |
|    |  +--------------------+  +--------------------+  +--------------------+  +--------------------+  |
|    +-------------------+------------------------------------+-------------------+-------------+    |
|                        |                                    |                   |                  |
|                        v                                    v                   v                  |
|    +--------------------------------------+  +---------------------+  +-----------------------+    |
|    |       PostgreSQL 16 Database         |  | Asynchronous Workers|  | SIEM & Event Bus      |    |
|    | - 16 Relational Normalized Tables    |  | - Scanner Worker    |  | - JSONL Audit Stream  |    |
|    | - Transactional Integrity & Cascades |  | - PDF Report Worker |  | - RFC 5424 Syslog Ingest |
|    | - Immutable Cryptographic Event Log  |  | - Drift Poller      |  | - Webhook Dispatcher  |    |
|    +--------------------------------------+  +----------+----------+  +-----------------------+    |
|                                                         |                                          |
|                                                         v Agentless (SSHv2 / WinRM / API)          |
|    +------------------------------------------------------------------------------------------+    |
|    |                                Target Infrastructure Scopes                              |    |
|    |   Linux (Ubuntu / RHEL)   |   Windows Server 2019/22   |   PostgreSQL DB   |   Kubernetes   |    |
|    +------------------------------------------------------------------------------------------+    |
+----------------------------------------------------------------------------------------------------+
```

---

---

## 1. End-to-End System Architecture

To understand how AEGIS achieves enterprise configuration compliance parity, its architecture must be analyzed alongside the established commercial reference model: **ARCON Security Configuration Management (SCM)**. Below is an in-depth breakdown of the commercial ARCON SCM architecture, the cloud-native AEGIS architecture, and their layer-by-layer architectural comparison.

---

### 1.1 Commercial ARCON SCM Architecture Blueprint (Industry Reference)

**ARCON SCM** is an established commercial security solution providing centralized compliance management, automated risk discovery, baseline deviation alerting, and push-based remediation across heterogeneous enterprise infrastructure.

![ARCON SCM Architecture Blueprint](diagrams/arcon-scm-architecture.svg)

#### Architectural Layers of ARCON SCM:
1. **Presentation & Governance Tier**: Enterprise web management console tailored for Security Administrators, IT Operations, External Compliance Auditors, and the CISO / Risk Governance Board.
2. **Central Management Server & Risk Engine**: Proprietary rackmount or virtual appliance running core orchestration services, including network sweep asset discovery, master policy binding, continuous configuration drift calculations, multi-tier risk exception workflows, and audit reporting.
3. **Benchmark & Rule Catalog**: Pre-packaged, vendor-curated compliance libraries spanning CIS Benchmarks (Levels 1 & 2), DISA STIG specifications, and regulatory frameworks (PCI-DSS 4.0, NIST SP 800-53, ISO/IEC 27001), complemented by a custom rule authoring studio.
4. **Enterprise Integrations & Ecosystem**: Deep native integration with ARCON Privileged Access Management (PAM) for just-in-time credential checkout, enterprise ITSM/CMDB platforms (ServiceNow, Jira), and SIEM SOC engines (Splunk, IBM QRadar, Micro Focus ArcSight) via CEF/Syslog feeds.
5. **Transport & Assessment Execution Layer**: Primary agentless communication via SSHv2 (Unix/Linux), WinRM/PowerShell (Windows Server), and native SQL drivers (Oracle, MS SQL, DB2, PostgreSQL). A proprietary lightweight endpoint agent is deployed for isolated or air-gapped endpoints.
6. **Managed Target Infrastructure**: Broad support across enterprise Linux (RHEL, SUSE, Ubuntu, AIX), Windows Server & Active Directory, enterprise databases, and perimeter network/security appliances (Cisco, Palo Alto, Fortinet).

#### ARCON SCM Topology (Mermaid Diagram)

```mermaid
graph TD
    subgraph Layer 1: Presentation & Governance
        ADM[Security Administrators]
        OPS[IT Operations / Custodians]
        AUD[Compliance Auditors]
        CISO[CISO / Executive Board]
        CONSOLE[ARCON SCM Unified Management Console]
        ADM --> CONSOLE
        OPS --> CONSOLE
        AUD --> CONSOLE
        CISO --> CONSOLE
    end

    subgraph Layer 2: Central Management Server & Risk Engine
        DISC[Asset Discovery & CMDB Sync]
        POL[Policy & Benchmark Orchestrator]
        DRIFT_ENG[Continuous Drift Analyzer]
        EXC_ENG[Risk Exception & SoD Engine]
        REM_ENG[Push Remediation Engine]
        REP_ENG[Audit & Compliance Reporting]
        CONSOLE --> DISC
        CONSOLE --> POL
        CONSOLE --> DRIFT_ENG
        CONSOLE --> EXC_ENG
        CONSOLE --> REM_ENG
        CONSOLE --> REP_ENG
    end

    subgraph Layer 3: Policy, Benchmarks & Catalog
        CIS[CIS Benchmarks L1 & L2]
        STIG[DISA STIG Hardening Specs]
        REG[Regulatory Mappings: PCI/NIST/ISO]
        CUSTOM[Custom Rule Authoring Studio]
        POL --- CIS
        POL --- STIG
        POL --- REG
        POL --- CUSTOM
    end

    subgraph Layer 4: Enterprise Ecosystem & Integrations
        PAM[ARCON PAM / Vault Credential Store]
        ITSM[ServiceNow / Jira ITSM & Tickets]
        SIEM_FWD[Splunk / QRadar SIEM Forwarder]
        IAM[Active Directory / Entra ID SSO]
        DISC <--> ITSM
        POL <--> PAM
        REP_ENG --> SIEM_FWD
        CONSOLE <--> IAM
    end

    subgraph Layer 5: Transport & Assessment Layer
        SSH_TR[Agentless SSHv2 Collector]
        WIN_TR[Agentless WinRM / PowerShell Remoting]
        DB_TR[Native DB Connectors: Oracle/MSSQL/PG]
        AGENT_TR[Lightweight Endpoint Micro-Agent]
        REM_ENG --> SSH_TR
        REM_ENG --> WIN_TR
        REM_ENG --> DB_TR
        REM_ENG --> AGENT_TR
    end

    subgraph Layer 6: Target Infrastructure Scopes
        T_LNX[Enterprise Linux: RHEL / Ubuntu / AIX]
        T_WIN[Windows Server 2016-2022 & AD]
        T_DB[Enterprise DBs: Oracle / SQL Server / PG]
        T_NET[Network Appliances: Cisco / Palo Alto]
        SSH_TR --> T_LNX
        WIN_TR --> T_WIN
        DB_TR --> T_DB
        AGENT_TR --> T_LNX
        AGENT_TR --> T_WIN
        SSH_TR --> T_NET
    end
```

---

### 1.2 AEGIS SCM Cloud-Native Architecture Blueprint

**AEGIS SCM** takes the proven operational patterns of commercial SCM systems and implements them in a modern, decoupled, cloud-native microservice architecture. It eliminates proprietary hardware locks and vendor silos while providing complete cryptographic transparency, dry-run remediation simulation, and real-time configuration drift surveillance.

![AEGIS SCM Architecture Blueprint](diagrams/aegis-scm-architecture.svg)

#### Architectural Layers of AEGIS SCM:
1. **Presentation Tier (AEGIS Web Console)**: React 18 Single-Page Application (SPA) built with Vite, TypeScript, and Tailwind CSS v4. Features a dual-mode design system (Obsidian Dark and Slate-50 Light), linear-style Command Palette (`Cmd+K`), interactive Recharts telemetry curves, and slide-out finding inspection drawers.
2. **API Gateway & Security Core**: Node.js 20+ Express REST service enforcing RFC-compliant Bearer JWT authentication, TOTP Multi-Factor Authentication (MFA), 4-tier Role-Based Access Control (RBAC), and mathematical Segregation of Duties (SoD) validation.
3. **Analytical & Orchestration Engines**:
   - **Continuous Drift Engine**: Computes weekly drift velocity and deviation percentages against immutable baseline snapshots.
   - **Regulatory Crosswalk Matrix**: 26 live mapped standard controls evaluating compliance across CIS v8, NIST SP 800-53, PCI-DSS 4.0, and ISO/IEC 27001.
   - **Tri-Format Push Remediation Generator**: Synthesizes idempotent remediation code in Ansible YAML, POSIX Shell, and PowerShell, accompanied by pre-flight dry-run simulation.
   - **Segregation of Duties (SoD) Exception Engine**: Guarantees risk waivers cannot be self-approved by asset custodians.
4. **Persistence & Cryptographic Datastore**: **PostgreSQL 16** datastore featuring 16 normalized relational entities, strict foreign key cascades, append-only SHA-256 evidence linking, and persistent asynchronous job queues (`pg-boss`).
5. **Asynchronous Worker Fleet**: Autonomous worker pool comprising the Scanner Worker (with target timeouts and liveness heartbeats), the Report Worker (compiling cryptographically signed PDF compliance briefs), and the Integration Worker (dispatching SIEM JSONL events and ITSM webhooks).
6. **Multi-Platform Collectors**: Agentless collectors interfacing with target environments via SSHv2, WinRM, native PostgreSQL connections, and the Kubernetes API.

#### AEGIS SCM Topology (Mermaid Diagram)

```mermaid
graph TD
    subgraph Presentation Tier
        UI[AEGIS Web Console<br/>React 18 + TS + Tailwind v4]
        CMD[Linear Cmd+K Palette]
        CHARTS[Recharts Telemetry Curves]
        THEME[Dual-Mode: Obsidian / Slate]
        UI --- CMD
        UI --- CHARTS
        UI --- THEME
    end

    subgraph API Gateway & Security Core
        API[API Server :8081<br/>Node.js 20+ / Express]
        AUTH[Auth & RBAC Module<br/>Bearer JWT + MFA TOTP]
        SOD[SoD Enforcer<br/>Gatekeeper Logic]
        ACL[Object ACLs<br/>Asset Ownership Filter]
        API --> AUTH
        API --> SOD
        API --> ACL
    end

    subgraph Analytical & Orchestration Engines
        DRIFT[Drift Engine<br/>Deviation Matrix & Velocity]
        COMP[Compliance Crosswalk<br/>CIS / NIST / PCI / ISO]
        REMED[Remediation Generator<br/>Ansible / Bash / PowerShell]
        POLICY_ENG[Policy Versioner<br/>Immutable Releases]
        API --> DRIFT
        API --> COMP
        API --> REMED
        API --> POLICY_ENG
    end

    subgraph Persistence & Audit Store
        DB[(PostgreSQL 16<br/>16 Relational Tables)]
        QUEUE[(pg-boss Job Queues<br/>scan_jobs & report_jobs)]
        SIEM[(SIEM Event Bus<br/>JSONL Immutable Log)]
        DB --- QUEUE
    end

    subgraph Asynchronous Worker Fleet
        SW[Scanner Worker<br/>Job Poller & Heartbeat]
        RW[Report Worker<br/>PDFKit Attestation Briefs]
        IW[Integration Worker<br/>ITSM / SIEM Forwarder]
    end

    subgraph Multi-Platform Collectors & Targets
        LNX[Linux Hosts<br/>Ubuntu / RHEL / SSHv2]
        WIN[Windows Servers<br/>WinRM / PowerShell]
        K8S[Kubernetes Clusters<br/>API Server / Kubelet]
        PG[PostgreSQL Databases<br/>Config / Role Queries]
        FIXTURE[Local CI Fixtures<br/>Deterministic Loop]
    end

    UI -->|Bearer JWT / REST| API
    API -->|Pool Queries| DB
    API -->|Append Audit Trail| SIEM

    QUEUE -->|Claim Jobs| SW
    QUEUE -->|Claim Reports| RW
    QUEUE -->|Claim Webhooks| IW

    SW -->|Agentless SSHv2| LNX
    SW -->|Agentless WinRM| WIN
    SW -->|REST API Calls| K8S
    SW -->|SQL Queries| PG
    SW -->|Synthetic Checks| FIXTURE

    SW -->|Store Evidence & Findings| DB
    RW -->|Store Attested PDF| DB
    IW -->|Forward Events| SIEM
```

---

### 1.3 Architectural Comparison & Layer-by-Layer Mapping

The following diagram and mapping matrix illustrate the structural correspondence between ARCON SCM and AEGIS SCM:

![Architectural Comparison: ARCON SCM vs. AEGIS SCM](diagrams/architectural-comparison.svg)

```mermaid
flowchart LR
    subgraph ARCON SCM Commercial Architecture
        A1[Console Web Portal] --> A2[Proprietary Appliance Server]
        A2 --> A3[Closed Benchmark Catalog]
        A2 --> A4[Embedded Push Remediation]
        A2 --> A5[Proprietary Datastore]
        A2 --> A6[Agentless + Endpoint Agent]
    end

    subgraph Architectural Equivalence Boundary
        M1[Presentation Equivalence]
        M2[Security & Orchestration Equivalence]
        M3[Benchmark Catalog Equivalence]
        M4[Remediation Equivalence]
        M5[Persistence & Audit Equivalence]
        M6[Transport & Execution Equivalence]
    end

    subgraph AEGIS SCM Cloud-Native Architecture
        B1[React 18 SPA Console] --> B2[Node.js 20+ API Gateway]
        B2 --> B3[Versioned CIS / NIST / PCI Catalog]
        B2 --> B4[Dynamic Tri-Format Generator + Dry-Run]
        B2 --> B5[PostgreSQL 16 + SHA-256 Audit Chains]
        B2 --> B6[Worker Fleet + SSHv2 / WinRM / K8s]
    end

    A1 -.-> M1 -.-> B1
    A2 -.-> M2 -.-> B2
    A3 -.-> M3 -.-> B3
    A4 -.-> M4 -.-> B4
    A5 -.-> M5 -.-> B5
    A6 -.-> M6 -.-> B6
```

#### Detailed Layer Comparison Matrix:

| Architectural Layer | Commercial ARCON SCM | AEGIS SCM Platform (Current Core) | Architectural Advantages of AEGIS |
| :--- | :--- | :--- | :--- |
| **Presentation Tier** | Centralized web portal embedded in appliance; traditional table-heavy layouts. | React 18 SPA + Vite + Tailwind v4, Dual-Mode (Obsidian Dark / Slate Light), Linear Cmd+K palette, Recharts telemetry. | Superior developer & operator ergonomics, zero-latency client filtering, modern responsive layout. |
| **Gateway & Security** | Monolithic server service with proprietary communications and internal RBAC. | Node.js 20+ Express REST API, RFC Bearer JWT + TOTP MFA, 4 segregated personas, mathematical SoD gatekeeper. | Fully audited open API contracts (OpenAPI 3.0), mathematically enforced Segregation of Duties. |
| **Benchmark Catalog** | Pre-packaged closed library, vendor-controlled update cycle. | Immutable versioned catalog with 26 live regulatory crosswalks (CIS v8 L1/L2, NIST 800-53, PCI-DSS, ISO 27001). | Full transparency into control logic, custom JSON versioning, and zero vendor lock-in. |
| **Remediation Engine** | Push-based automated rollback scripts delivered via agentless transport. | Dynamic generation of Ansible YAML, POSIX Shell, and PowerShell playbooks with pre-flight dry-run simulation. | Operators can safely inspect and simulate dry-run playbooks before committing changes to production. |
| **Persistence & Audit** | Proprietary database embedded in appliance; vendor-managed backups. | PostgreSQL 16 with 16 normalized relational entities, ACID isolation, SHA-256 evidence hashing, append-only logs. | Complete data sovereignty, standard database tooling, and cryptographically verifiable evidence. |
| **Transport & Execution** | Agentless SSH/WinRM + proprietary lightweight endpoint agent for air-gapped zones. | Agentless SSHv2, WinRM, PostgreSQL SQL driver, Kubernetes REST API, and local test fixtures. | Standard open protocols, decoupled horizontal worker pool scaling via queue workers. |
| **Deployment Model** | Hardware rackmount appliance or large monolithic virtual appliance image. | Containerized microservice topology via Docker Compose, multi-platform container images. | Ephemeral testing, CI/CD integration, rapid cloud-native scaling across Kubernetes/Nomad. |

---

---

## 2. Data Architecture & Relational Schema Design

The AEGIS datastore utilizes **PostgreSQL 16** with strict foreign key constraints, unique indexing, and transactional isolation. The schema is organized into 16 core relational entities:

### Entity Relationship Model (Mermaid Diagram)

```mermaid
erDiagram
    POLICIES ||--o{ POLICY_VERSIONS : "versions"
    POLICY_VERSIONS ||--o{ CONTROLS : "contains"
    CONTROLS ||--o{ FRAMEWORK_MAPPINGS : "crosswalks"
    
    ASSETS ||--o{ ASSET_GROUP_MEMBERSHIPS : "grouped in"
    ASSET_GROUPS ||--o{ ASSET_GROUP_MEMBERSHIPS : "contains"
    
    ASSETS ||--o{ SCAN_JOBS : "targets"
    POLICY_VERSIONS ||--o{ SCAN_JOBS : "evaluates with"
    SCAN_JOBS ||--o{ SCAN_RESULTS : "yields"
    CONTROLS ||--o{ SCAN_RESULTS : "evaluated in"
    
    ASSETS ||--o{ FINDINGS : "observed on"
    CONTROLS ||--o{ FINDINGS : "violates"
    SCAN_RESULTS ||--o{ FINDINGS : "detects"
    
    FINDINGS ||--o{ EXCEPTION_REQUESTS : "waived by"
    EXCEPTION_REQUESTS ||--o{ EXCEPTION_APPROVALS : "adjudicated by"
    
    ASSETS ||--o{ BASELINE_SNAPSHOTS : "anchored to"
    ASSETS ||--o{ DRIFT_EVENTS : "experiences"
    
    USERS ||--o{ AUDIT_EVENTS : "initiates"
```

### Relational Table Dictionary

| Table Name | Primary Role | Key Integrity Constraints |
| :--- | :--- | :--- |
| `policies` | High-level baseline policy definitions (e.g. Linux CIS Hardening). | Unique `name`, versioning counter. |
| `policy_versions` | Immutable releases of a policy (`draft`, `published`, `deprecated`). | Unique `(policy_id, version)`, checksum hash. |
| `controls` | Technical configuration rules (check logic, remediation script, expected value). | Unique `control_code`, foreign key to `policy_versions`. |
| `framework_mappings` | Crosswalk links to regulatory standards (CIS v8, NIST 800-53, PCI-DSS, ISO 27001). | Compound key `(control_id, framework_name, framework_control_id)`. |
| `assets` | Physical and virtual endpoints (hosts, databases, cloud projects, clusters). | Unique `hostname` or `identifier`, criticality score (`critical`, `high`, `medium`, `low`). |
| `asset_groups` | Logical organizational and network scopes (Production DMZ, PCI CDE, Staging). | Unique `name`, query expression. |
| `asset_group_memberships` | Mapping between assets and groups. | Composite PK `(asset_id, group_id)`. |
| `scan_jobs` | Work tickets for asynchronous scanning. | States: `queued`, `running`, `completed`, `failed`. Target timeout limits. |
| `scan_results` | Individual control execution outputs. | Stores stdout, stderr, execution duration, and evaluation status (`pass`, `fail`, `error`). |
| `findings` | Configuration discrepancies requiring remediation or waiver. | Lifecycle: `open`, `in_remediation`, `fixed_pending_validation`, `remediated`, `exception_granted`, `suppressed`, `closed`. |
| `exception_requests` | Risk waiver requests submitted by asset custodians. | Tracks compensating controls, justification, expiry timestamp, and status (`pending`, `approved`, `rejected`, `revoked`). |
| `exception_approvals` | Immutable audit records of exception decisions. | Segregation of Duties gatekeeper check: `approver_id != requester_id`. |
| `baseline_snapshots` | State anchors representing approved system configurations. | JSON configuration tree, timestamped hash. |
| `drift_events` | Granular deviations from baseline snapshots. | Tracks drifted parameter, detected value, baseline value, and severity. |
| `audit_events` | Append-only tamper-evident event log. | Actor ID, action type, IP address, diff payload, cryptographic signature. |
| `worker_heartbeats` | Asynchronous worker liveness and capacity tracker. | Worker ID, queue type, active job count, timestamp. |

---

## 3. Security, Cryptography & Access Control Model

AEGIS implements a defense-in-depth security model designed for zero-trust enterprise compliance:

### Role-Based Access Control (RBAC) & Segregation of Duties (SoD)

The access control architecture provides four segregated personas:

```mermaid
flowchart TD
    subgraph Personas
        SA[Security Admin]
        AO[Asset Owner]
        RA[Risk Approver]
        CA[Compliance Auditor]
    end

    subgraph Operations
        POL[Create / Edit Policies]
        SCAN[Trigger Scans]
        REM[Execute Push Remediation]
        REQ[Request Risk Exception]
        APP[Approve / Reject Exception]
        REP[Export Compliance Reports]
        AUD[Inspect Audit Log]
    end

    SA --> POL
    SA --> SCAN
    SA --> REM
    SA --> REP
    SA --> AUD

    AO --> REQ
    AO -.->|Forbidden| APP
    AO -->|View Owned Assets Only| SCAN

    RA --> APP
    RA -.->|Forbidden if Asset Owned| APP
    RA --> REP

    CA --> REP
    CA --> AUD
    CA -.->|Read-Only Across All| POL
```

1. **Security Administrator (`security.admin`)**:
   - Master policy configuration, scan scheduling, remediation execution, drift monitoring, and compliance matrix certification.
2. **Asset Custodian / Owner (`asset.owner`)**:
   - Access strictly filtered to infrastructure within their designated scopes. Can review active findings, inspect baseline diffs, and submit temporary exception requests. **Strictly barred from approving exceptions**.
3. **Risk Governance Approver (`risk.approver`)**:
   - Evaluates exception requests against operational risk criteria. **Enforced Segregation of Duties (SoD)** prevents risk approvers from granting waivers on assets they custody.
4. **Independent Auditor (`auditor`)**:
   - Complete read-only attestation view across configuration history, scan results, cryptographic evidence chains, and audit logs. Barred from initiating scans or altering configurations.

### Cryptographic Evidence Chaining & Tamper Resistance
- **Finding Evidence Hashes**: When a scan detects a non-compliant state, the raw command output and environment telemetry are hashed with **SHA-256**, guaranteeing that finding evidence cannot be retroactively altered in the database.
- **Audit Log Attestation**: System audit events in `audit_events` are append-only. Each log entry incorporates the hash of the preceding record, forming a cryptographically verifiable chain.

---

## 4. Scanning, Evaluation & Remediation Engine

AEGIS provides an agentless and multi-platform scan execution engine:

### Scan Execution & Automated Remediation Sequence (Mermaid Diagram)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Security Admin
    participant Web as AEGIS Web Console
    participant API as API Server Gateway
    participant DB as PostgreSQL 16
    participant Worker as Scanner Worker
    participant Target as Monitored Target (Linux/Win/DB)

    Admin->>Web: Launch Scan (Target Scope + Policy)
    Web->>API: POST /api/v1/scans
    API->>DB: INSERT INTO scan_jobs (status='queued')
    API-->>Web: 202 Accepted (Job ID)

    Worker->>DB: SELECT * FROM scan_jobs WHERE status='queued' FOR UPDATE
    DB-->>Worker: Lock and Dispatch Job
    Worker->>Target: Establish SSHv2 / WinRM Connection
    Worker->>Target: Execute Rule Logic (e.g. check sshd_config)
    Target-->>Worker: Return Stdout, Stderr, Exit Code
    Worker->>Worker: Evaluate Output vs Control Expected Value
    
    alt Configuration Non-Compliant
        Worker->>DB: INSERT INTO scan_results (status='fail')
        Worker->>DB: INSERT INTO findings (status='open', hash=SHA256)
    else Configuration Compliant
        Worker->>DB: INSERT INTO scan_results (status='pass')
    end
    Worker->>DB: UPDATE scan_jobs SET status='completed'

    Admin->>Web: Click Auto-Remediate (⚡)
    Web->>API: GET /api/v1/findings/:id/remediation-script
    API->>API: Dynamically generate Ansible / Bash / PowerShell
    API-->>Web: Return Playbook Content
    Admin->>Web: Click "Dry-Run" or "Apply Fix Now"
    Web->>API: POST /api/v1/findings/:id/remediate
    API->>Target: Dispatch Live Remediation Command
    Target-->>API: Command Return Code 0
    API->>DB: UPDATE findings SET status='fixed_pending_validation'
    API-->>Web: 200 OK (Remediation Dispatched)
```

### Remediation Playbook Generators
The engine dynamically compiles three executable formats for each finding:
1. **Ansible Playbook (YAML)**:
   - Includes state assertion, pre-flight dependency verification, and idempotent state restoration.
2. **POSIX Bash Script (`.sh`)**:
   - Hardened with `set -euo pipefail`, checking file existence, backing up target files to `.bak`, and verifying exit code 0.
3. **PowerShell Script (`.ps1`)**:
   - Hardened with `$ErrorActionPreference = 'Stop'`, utilizing native WMI and registry cmdlets.

---

## 5. Real-Time Configuration Drift & Entropy Engine

The AEGIS Drift Engine continuously monitors configuration decay between scheduled compliance audits.

### Mathematical Formulation
Configuration drift across an infrastructure estate is calculated via:

$$\text{System Drift Rate } (D) = \left( \frac{\sum_{i=1}^{N} \text{Asset Drift Score}_i}{N} \right) \times 100\%$$

$$\text{Drift Velocity } (V) = \frac{\Delta \text{Drift Events}}{\Delta t_{\text{weeks}}}$$

### Drift Mitigation Workflow (Mermaid Diagram)

```mermaid
flowchart LR
    A[Approved Baseline Snapshot] -->|Compare| B[Active System Telemetry]
    B --> C{State Matches?}
    C -->|Yes| D[Status: IN_BASELINE]
    C -->|No| E[Status: DRIFTED / CRITICAL_DRIFT]
    E --> F[Record drift_events]
    F --> G[Slide-out Drawer: Expected vs Detected Diff]
    G --> H[Action: Re-align to Baseline]
    H --> I[Bulk Remediation Playbook Dispatched]
    I --> D
```

---

## 6. Multi-Framework Regulatory Compliance Crosswalk

AEGIS provides an algorithmic crosswalk engine mapping individual low-level technical controls to major regulatory governance standards:

```mermaid
flowchart TD
    TC[Technical Controls<br/>CIS Linux / Windows / PostgreSQL]
    
    subgraph Framework Crosswalk Engine
        MAP{Mapping Resolution}
    end

    subgraph Regulatory Standards
        CIS[CIS Controls v8<br/>Basic / Foundational / Org]
        NIST[NIST SP 800-53 Rev 5<br/>AC, SC, IA, AU Families]
        PCI[PCI-DSS v4.0<br/>Req 2, Req 8, Req 10]
        ISO[ISO/IEC 27001:2022<br/>Annex A Controls]
    end

    TC --> MAP
    MAP -->|direct / partial| CIS
    MAP -->|direct / partial| NIST
    MAP -->|direct / partial| PCI
    MAP -->|direct / partial| ISO
```

### Crosswalk Matrix Sample
| Control Code | Title | CIS Controls v8 | NIST SP 800-53 Rev 5 | PCI-DSS v4.0 | ISO/IEC 27001:2022 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `CIS-LNX-SSH-01` | Disable SSH Root Login | 5.2.8 | AC-3, AC-6(2) | Req 2.2.4 | A.9.2.6, A.9.4.2 |
| `CIS-LNX-PWD-02` | Password Authentication Disabled | 5.2.3 | IA-2(1), IA-5(1) | Req 8.3.1 | A.9.4.3 |
| `CIS-WIN-RDP-01` | Enforce RDP Network Level Auth | 4.1 | SC-8, SC-13 | Req 2.2.7 | A.13.1.1 |
| `CIS-PG-SSL-01` | Enforce SSL/TLS for Client Conns | 3.10 | SC-8(1), SC-13 | Req 4.1.2 | A.10.1.1 |

---

## 7. Frontend Design System & Visual Architecture

The **AEGIS Web Console** is built using React 18, TypeScript, and Vite, featuring an enterprise dual-mode design system:

### Visual Hierarchy & Token Design

| Design Token | Dark Mode (Cyber Obsidian) | Light Mode (Enterprise Slate) | Purpose |
| :--- | :--- | :--- | :--- |
| `--bg` | `#090D16` | `#F8FAFC` | Page canvas background |
| `--surface` | `#0F172A` | `#FFFFFF` | Card panels, data tables, navigation bars |
| `--surface-elevated`| `#162035` | `#FFFFFF` | Modals, slide-out drawers, command palette |
| `--raised` | `#1E293B` | `#F1F5F9` | Hover states, inputs, table header rows |
| `--line` | `rgba(255, 255, 255, 0.08)` | `#E2E8F0` | Subtle hairline dividers |
| `--fg` | `#F8FAFC` | `#0F172A` | High-contrast primary typography |
| `--muted` | `#94A3B8` | `#64748B` | Secondary explanatory copy |
| `--accent` | `#F59E0B` (Electric Amber) | `#D97706` (Deep Amber) | Interactive triggers, primary buttons |
| `--ok` | `#10B981` (Emerald) | `#059669` (Forest Emerald) | Compliant, passed controls |
| `--critical` | `#EF4444` (Vibrant Red) | `#DC2626` (Crimson) | Failing controls, critical drift |

### Responsive Micro-Interactions & Modals
- **Command Palette (`Ctrl+K` / `Cmd+K`)**: Alfred/Linear-style global search and jump navigation with keyboard shortcuts (`↑`, `↓`, `↵`, `Esc`).
- **Slide-Over Drawers**: Slide-over drawer with `shadow-2xl` and backdrop blur for detailed baseline diffs and asset inspection.
- **Dynamic Recharts Telemetry**: Compliance score trajectories and drift velocity area charts dynamically binding grid and tooltip styling to CSS tokens.

---

## 8. Asynchronous PDF Reporting & Event Streaming

1. **Cryptographically Attested PDF Reports**:
   - The Report Worker process compiles executive compliance briefs asynchronously using PDFKit.
   - Embeds overall compliance score, framework breakdown bars, critical finding inventories, and SHA-256 cryptographic signatures.
2. **SIEM Event Streaming**:
   - Real-time compliance events are emitted to an immutable JSONL stream (`backend/scm-platform/data/siem/`) and can be ingested by Splunk, IBM QRadar, or Elastic SIEM via standard syslog forwarders.

---

## 9. Comprehensive Application Functionality Comparison

The following multi-dimensional matrix compares **AEGIS SCM** against commercial **ARCON SCM** and general configuration management tools (such as OpenSCAP / Chef InSpec):

### Comparison Matrix across 12 Core Capabilities

| Technical Dimension | Commercial ARCON SCM | AEGIS SCM Platform (Current Core) | OpenSCAP / InSpec / Scripts |
| :--- | :--- | :--- | :--- |
| **1. Benchmark Catalog** | Pre-packaged CIS L1/L2, DISA STIG, NIST across Linux, Windows, DB, Network. | **Full CIS Libraries**: Linux L1/L2, Windows Server 2019/22, PostgreSQL with check and rollback logic. | Manual XCCDF/SCAP XML authoring required. |
| **2. Automated Push Remediation** | Native push remediation via agentless SSH/WinRM playbooks. | **Dynamic Tri-Format Generator**: Ansible YAML, POSIX Shell, and PowerShell with Dry-Run mode. | Manual script execution; no automated dry-run simulator. |
| **3. Real-Time Drift Surveillance** | Continuous baseline comparison, drift velocity tracking. | **Continuous Drift Engine**: System drift %, drift velocity/week, baseline deviation diffs, 1-click realignment. | Batch scans only; no continuous drift velocity tracking. |
| **4. Regulatory Compliance Crosswalk** | Multi-framework crosswalk: CIS, NIST 800-53, PCI-DSS, ISO 27001, HIPAA. | **26 Live Regulatory Mappings**: Real-time crosswalk scoring with CSV export certification. | Fragmented; individual profile mappings with no live unified matrix. |
| **5. Segregation of Duties (SoD)** | Multi-tier risk exception requests with role segregation. | **Database & API Enforced SoD**: Asset owners cannot approve their own waivers; approvers cannot waive owned assets. | None; exceptions managed outside tool via tickets. |
| **6. Evidence & Attestation** | Cryptographic evidence storage, signed PDF auditor briefs. | **SHA-256 Evidence Hashing**: Immutable audit logs, asynchronous PDF report generation worker. | Raw text output logs; no cryptographic evidence chains. |
| **7. Access Control (RBAC)** | Enterprise RBAC with granular persona views. | **Role-Based Access Control**: 4 segregated personas (`security.admin`, `asset.owner`, `risk.approver`, `auditor`). | Basic CLI permissions or single admin portal. |
| **8. Agent & Transport Architecture** | Proprietary lightweight endpoint agent + agentless SSH/WinRM. | **Hybrid**: Agentless SSHv2, WinRM, local fixtures, and extensible endpoint agent telemetry. | Agent-heavy (Chef/Puppet) or SSH-only. |
| **9. SIEM & Syslog Ingestion** | Real-time CEF/Syslog forwarding to enterprise SIEMs. | **Real-Time SIEM Ingestion**: Append-only JSONL event stream, syslog forwarders, and webhook emitters. | Batch log file exports. |
| **10. UI/UX Design System** | Traditional enterprise web portal. | **Modern Dual-Mode UI**: Obsidian Dark & Slate Light modes, Linear-style Cmd+K palette, Recharts curves. | Basic web UI or CLI-only interface. |
| **11. Deployment Architecture** | Proprietary rackmount appliance or enterprise VM image. | **Cloud-Native & Containerized**: Docker Compose, PostgreSQL 16, microservice worker pool. | Package installs (`apt`/`yum`) or Ruby gem setups. |
| **12. Extensibility & Open Standards** | Closed proprietary codebase with vendor SDK. | **Open & Extensible**: Modular Node.js scanner plugins, REST APIs, and numbered SQL migrations. | Open source script libraries. |

### Capability Radar Topology (Mermaid Diagram)

```mermaid
quadrantChart
    title Enterprise SCM Capability & Usability Landscape
    x-axis Low Openness / Proprietary --> High Openness / Extensibility
    y-axis Basic Compliance --> Advanced SCM (Drift + Push Remediation + SoD)
    quadrant-1 Modern Enterprise Clones
    quadrant-2 Legacy Commercial Giants
    quadrant-3 Script-Based Scanners
    quadrant-4 Community Frameworks
    "Commercial ARCON SCM": [0.15, 0.92]
    "AEGIS SCM Platform": [0.85, 0.88]
    "OpenSCAP / SCAP Tools": [0.75, 0.35]
    "Chef InSpec": [0.65, 0.50]
    "Custom Cron Scripts": [0.90, 0.15]
```

---

## 10. Verification and Operational Commands

### Health Check & Service Verification
To test and verify the operational readiness of the AEGIS platform:

```powershell
# 1. Verify PostgreSQL Database Connectivity & Migrations
docker compose -f "backend/scm-platform/deployments/docker/compose.yaml" ps

# 2. Run Backend Integration & Unit Tests
cd "backend/scm-platform"
npm test

# 3. Validate Frontend Compilation & Type Safety
cd "frontend"
npm run lint
npm run build

# 4. Launch Local Development Stack
# Terminal 1: Core API Server
cd "backend/scm-platform/apps/api-server" && npm run dev
# Terminal 2: Scanner Worker
cd "backend/scm-platform/apps/scanner-worker" && npm run dev
# Terminal 3: Web Console
cd "frontend" && npm run dev
```

---

## Conclusion

**AEGIS SCM** delivers a modern, high-integrity implementation of commercial Security Configuration Management capabilities. By integrating CIS benchmark libraries, automated tri-format remediation playbooks, real-time configuration drift detection, Segregation of Duties exception governance, and an enterprise dual-mode user interface, the platform provides security teams with continuous visibility and enforcement over their infrastructure posture.
