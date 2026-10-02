# AEGIS SCM — Master Execution Plan
## Next-Generation Evolution: Closed-Loop Remediation, Vault Infrastructure & Windows Fleet Unification

> **Document Status:** Authoritative Master Architectural Roadmap & Implementation Blueprint  
> **Active Baseline:** All 8 Microservices Live & Healthy (`:8081`, `:3001`–`:3007`), `@aegis/cli` Operational with Diagnostic Tracing (`--health`, `--trace`), 131/131 Passing Tests  
> **Compliance Standards:** Strict adherence to the 11 Golden Rules of System Architecture (`docs/rule.md`), Multi-Agent Living Handoff Protocol (`docs/agent.md`), and Pre-Commit Gate Criteria  

---

## 1. Executive Summary & Strategic Objectives

AEGIS SCM has successfully implemented and qualified its core multi-service control plane and interactive operator CLI:
- **Control Plane:** 8 autonomous microservices deployed in Docker Compose (`api-gateway`, `asset-service`, `policy-service`, `assessment-service`, `job-orchestrator`, `collector`, `finding-service`, `audit-service`).
- **Data & Message Plane:** Dedicated PostgreSQL 16 databases (`asset_db`, `policy_db`, `assessment_db`, `finding_db`, `audit_db`), RabbitMQ topic exchange topology with dead-letter queueing, and SHA-256 Merkle chained audit ledger.
- **Operator Interface:** `@aegis/cli` with real-time microservices health topology matrix (`--health`), step-by-step diagnostic observability (`--trace`), 4 denied rights enforcement, and Phase 1c Just-In-Time (JIT) root privilege elevation.

### Strategic Objective of This Next Phase
Transform AEGIS SCM from a **passive detection and drift-auditing system** into an **autonomous, closed-loop, policy-governed remediation and enterprise fleet management platform**:
1. **Automated Closed-Loop Remediation Engine (`remediation-service`)**: Shift from passive advisory playbooks to safe, automated execution with pre-flight snapshots, dry-run validations, automated rollback generation, and immediate post-remediation verification scans.
2. **Production HashiCorp Vault Server Integration**: Transition from simulated ephemeral Vault URIs to an active containerized HashiCorp Vault cluster with AppRole authentication, dynamic short-lived secret leasing, and automated lease revocation.
3. **CLI Windows Fleet Transport (WinRM / PowerShell Remoting)**: Extend `@aegis/cli` and the collector execution plane from Linux SSH targets to native Windows Server infrastructure, preserving the zero-mutation read-only perimeter across PowerShell cmdlets.
4. **End-to-End Synthetic Verification & Resilience Pipeline**: Build an automated integration test harness that exercises the complete multi-service lifecycle under real network conditions and chaos fault injection.

---

## 2. Global Execution Guardrails & Architectural Rules

Every workstream and artifact created in this phase must comply with the **11 Golden Rules** codified in [`docs/rule.md`](rule.md):

```mermaid
graph TD
    R1["Rule 1: Inspect First (docs/decision.md)"] --> R2["Rule 2: Database-per-Service (remediation_db)"]
    R2 --> R3["Rule 3: Single Container Image Everywhere"]
    R3 --> R4["Rule 4: Execution Plane Isolation (Collectors)"]
    R4 --> R5["Rule 5: Ephemeral Secrets & Memory Zeroing"]
    R5 --> R6["Rule 6: Expand / Migrate / Contract Schema"]
    R6 --> R7["Rule 7: Non-Root Execution (USER 10001:10001)"]
    R7 --> R8["Rule 8: Observability (live, ready, metrics, correlationId)"]
    R8 --> R9["Rule 9: Graceful Shutdown (30s SIGTERM Trap)"]
    R9 --> R10["Rule 10: Mandatory Session Handoff & ADR Logging"]
    R10 --> R11["Rule 11: Mandatory CLI Synchronization & Trace Observability"]
```

### Pre-Commit Gate (Zero-Tolerance Failure Conditions)
An agent's task is considered **FAILED** and must be rejected if:
1. Direct cross-database queries, shared database tables, or cross-service SQL joins are introduced.
2. Control plane APIs initiate direct SSH/WinRM connections to target assets (bypassing collectors/remediators).
3. Plaintext secrets, passwords, or persistent keys are hardcoded in code, `.env` files, or database tables.
4. Container images execute as `root` (`UID 0`).
5. Unit or integration tests fail or test coverage is omitted for new endpoints.
6. A service does not implement `/health/live` and `/health/ready`.
7. [`docs/decision.md`](decision.md) is left unmodified after completing substantive work.
8. The session conclusion omits the standardized 3-part handoff summary.
9. Backend microservice features are introduced without synchronizing `@aegis/cli` or diagnostic trace observability (`--trace`).
10. Remediation modifications occur on target nodes without a prior pre-flight state snapshot and reversible rollback script.

---

## 3. High-Level Target System Topology

```mermaid
graph TB
    subgraph Client & Operator Layer
        CLI["@aegis/cli (bin/aegis.js)<br/>Health Matrix & Diagnostic Tracer"]
        UI["Aegis Console (React 18 / Vite)<br/>Remediation Hub & Vault Settings"]
    end

    subgraph Control Plane (API Gateway :8081)
        GW["API Gateway / BFF (:8081)"]
        ASSET_SVC["asset-service (:3001)<br/>asset_db"]
        POLICY_SVC["policy-service (:3002)<br/>policy_db"]
        ASSESS_SVC["assessment-service (:3003)<br/>assessment_db"]
        FINDING_SVC["finding-service (:3006)<br/>finding_db"]
        AUDIT_SVC["audit-service (:3007)<br/>audit_db (SHA-256 Ledger)"]
        REMED_SVC["remediation-service (:3008)<br/>remediation_db (NEW)"]
    end

    subgraph Messaging & Orchestration
        MQ["RabbitMQ Broker (:5672)<br/>Direct Exchanges & DLQs"]
        ORCH["job-orchestrator (:3004)<br/>Leasing & Timeout Monitor"]
    end

    subgraph Security & Secrets Plane
        VAULT["HashiCorp Vault Server (:8200)<br/>AppRole Auth & Ephemeral Leases"]
    end

    subgraph Execution Plane (Outbound-Only)
        COL["collector (:3005)<br/>Outbound SSH / WinRM Inspection"]
        REM_WRK["remediation-worker<br/>Preflight Snapshot & Reversible Apply"]
    end

    subgraph Managed Fleet Targets
        LNX["Linux Fleet (SSH :2222)<br/>aegis-lab-linux"]
        WIN["Windows Fleet (WinRM :5985/:5986)<br/>aegis-win-server (NEW)"]
    end

    CLI -->|"HTTP / REST (X-Correlation-ID)"| GW
    UI -->|"HTTP / REST (Reverse Proxy)"| GW

    GW --> ASSET_SVC
    GW --> POLICY_SVC
    GW --> ASSESS_SVC
    GW --> FINDING_SVC
    GW --> AUDIT_SVC
    GW --> REMED_SVC

    ASSESS_SVC -->|"Publish scm.scan.jobs"| MQ
    REMED_SVC -->|"Publish scm.remediation.jobs"| MQ
    MQ --> ORCH
    MQ --> COL
    MQ --> REM_WRK

    COL -->|"Dynamic Credential Lease"| VAULT
    REM_WRK -->|"Dynamic Credential Lease"| VAULT

    COL -->|"Read-Only SSH / WinRM"| LNX
    COL -->|"Read-Only SSH / WinRM"| WIN
    REM_WRK -->|"Reversible Remediation"| LNX
    REM_WRK -->|"Reversible Remediation"| WIN

    COL -->|"Commit Attestations"| AUD_SVC
    REM_WRK -->|"Commit Attestations"| AUD_SVC
    REMED_SVC -->|"Trigger Post-Scan"| ASSESS_SVC
```

---

## 4. Workstream Breakdown & Detailed Engineering Specifications

### Workstream 1: Automated Closed-Loop Remediation Engine (`remediation-service`)

#### 1.1 Architectural Purpose & Boundaries
`remediation-service` (Port `3008`, PostgreSQL `remediation_db`) manages the complete lifecycle of drift remediation:
- Ingests confirmed findings from `finding-service`.
- Generates tailored, idempotent remediation plans (Ansible playbooks, Bash scripts, PowerShell scripts).
- Enforces an **approval policy engine** (auto-approve low-risk drift, manual approval required for tier-1 assets or high/critical controls).
- Orchestrates asynchronous execution via RabbitMQ.
- Guarantees **atomic rollback safety**: Every remediation step must capture a pre-flight state snapshot and compile an inverse rollback script before touching the target.
- Triggers an immediate post-remediation verification assessment to mathematically verify drift elimination.

#### 1.2 State Machine Lifecycle
```text
  [FINDING CREATED]
         │
         ▼
     [DRAFT] ───────────────► [REJECTED / CANCELLED]
         │
         ▼
[APPROVAL_PENDING] 
         │ (Policy Auto-Approval or SecOps Sign-off)
         ▼
     [APPROVED]
         │
         ▼
[PREFLIGHT_SNAPSHOT] ───────► (Capture SHA-256 state & generate rollback)
         │
         ▼
    [EXECUTING]
         │
    ┌────┴──────────────────────────┐
    ▼                               ▼
[VERIFYING]                     [FAILED]
    │                               │
    ├─────────────┐                 ▼
    ▼             ▼          [ROLLING_BACK]
[RESOLVED]   [DRIFT_PERSISTS]       │
                                    ▼
                             [ROLLED_BACK]
```

#### 1.3 Asynchronous AMQP Broker Topology
- **Exchange:** `scm.direct` (Direct topic exchange, durable)
- **Queues:**
  - `scm.remediation.jobs`: Consumed by remediation workers.
  - `scm.remediation.results`: Consumed by `remediation-service` for state transitions.
  - `scm.remediation.dlq`: Dead-letter queue for expired leases (TTL 300s) or execution panics.

#### 1.4 REST API Contract
| Method | Route | Description |
| :--- | :--- | :--- |
| `POST` | `/api/v1/remediations/plans` | Generates a remediation plan from one or more finding IDs. |
| `GET` | `/api/v1/remediations/plans` | Lists remediation plans with pagination, status, and asset filters. |
| `GET` | `/api/v1/remediations/plans/:id` | Returns full plan details, pre-flight snapshot schema, and dry-run diff. |
| `POST` | `/api/v1/remediations/plans/:id/approve` | Approves plan (checks approval rights and records approver identity). |
| `POST` | `/api/v1/remediations/plans/:id/execute` | Dispatches plan to RabbitMQ `scm.remediation.jobs`. |
| `POST` | `/api/v1/remediations/plans/:id/rollback` | Triggers immediate atomic rollback using cached inverse script. |
| `GET` | `/health/live` | Process uptime and health probe. |
| `GET` | `/health/ready` | Database pool and RabbitMQ channel readiness probe. |
| `GET` | `/health/metrics` | Prometheus metrics counters and duration histograms. |

#### 1.5 Database Schema (`remediation_db`)
```sql
-- Migration: 0001_create_remediation_schema.sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TYPE remediation_status AS ENUM (
    'DRAFT', 'APPROVAL_PENDING', 'APPROVED', 'PREFLIGHT_CAPTURED', 
    'EXECUTING', 'VERIFYING', 'RESOLVED', 'FAILED', 'ROLLING_BACK', 'ROLLED_BACK', 'CANCELLED'
);

CREATE TYPE remediation_strategy AS ENUM ('ANSIBLE', 'BASH', 'POWERSHELL');

CREATE TABLE remediation_plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    asset_id UUID NOT NULL,
    finding_ids UUID[] NOT NULL,
    status remediation_status NOT NULL DEFAULT 'DRAFT',
    strategy remediation_strategy NOT NULL,
    playbook_content TEXT NOT NULL,
    inverse_rollback_script TEXT,
    preflight_snapshot_hash VARCHAR(64),
    requires_approval BOOLEAN NOT NULL DEFAULT true,
    approved_by VARCHAR(128),
    approved_at TIMESTAMPTZ,
    executed_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    verification_scan_id UUID,
    correlation_id VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE remediation_execution_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    plan_id UUID NOT NULL REFERENCES remediation_plans(id) ON DELETE CASCADE,
    stage VARCHAR(64) NOT NULL,
    stdout TEXT,
    stderr TEXT,
    exit_code INTEGER,
    duration_ms INTEGER NOT NULL,
    attestation_event_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_remediation_plans_asset_id ON remediation_plans(asset_id);
CREATE INDEX idx_remediation_plans_status ON remediation_plans(status);
```

---

### Workstream 2: Production HashiCorp Vault Server Integration

#### 2.1 Architectural Objective
Replace the in-memory/simulated `VaultResolver` with a live **HashiCorp Vault cluster** running in Docker Compose, ensuring zero credentials exist in plain text.

#### 2.2 Vault Server Configuration & Secrets Engine Topology
- **Image:** `hashicorp/vault:1.15` running under dedicated non-root user `vault`.
- **Mount Path:** `secret/` (KV v2 secrets engine).
- **Storage Paths:**
  - `secret/data/aegis/fleet/linux/<asset-id>` $\to$ `{ "username": "aegis-audit", "private_key": "...", "passphrase": "" }`
  - `secret/data/aegis/fleet/windows/<asset-id>` $\to$ `{ "username": "AegisAudit", "password": "...", "domain": "WORKGROUP" }`
  - `secret/data/aegis/fleet/root/<asset-id>` $\to$ `{ "username": "root", "private_key": "...", "justification_required": true }`

#### 2.3 Authentication & Leasing Protocol
- **Control Plane Services (`collector`, `remediation-service`, `api-gateway`):** Authenticate using **Vault AppRole** (`VAULT_ROLE_ID`, `VAULT_SECRET_ID`).
- **Dynamic Lease TTL:**
  - Routine audit credentials: TTL 15 minutes.
  - Privileged JIT root elevation: TTL 5 minutes (enforces hard timeout on emergency root access).
- **Automated Lease Revocation & Memory Zeroing:**
  - When the collector or CLI disconnects, it calls `POST /v1/sys/leases/revoke` for the active lease ID.
  - Runtime memory buffer zeroing is executed in `finally` blocks, nullifying strings and buffers.

#### 2.4 Vault Client Implementation (`@aegis/vault-client`)
Build a reusable shared monorepo package `backend/packages/vault-client` implementing:
```javascript
export class VaultClient {
  async authenticateAppRole(roleId, secretId);
  async resolveSecret(vaultUri, correlationId);
  async leasePrivilegedCredential(vaultUri, justification, correlationId);
  async revokeLease(leaseId);
  async withEphemeralCredentials(vaultUri, correlationId, fn);
}
```

---

### Workstream 3: CLI Windows Fleet Transport (WinRM / PowerShell Remoting)

#### 3.1 Architectural Objective
Extend `@aegis/cli` (`backend/apps/aegis-cli`) and `collector` (`backend/apps/collector`) to natively audit and remediate Windows Server targets (`aegis-win-server`), enforcing the **Zero-Mutation Read-Only Invariant** across all Windows command executions.

#### 3.2 Security Perimeter: The 4 Denied Rights for Windows
The `RightsPolicy` engine ([`rightsPolicy.js`](../backend/apps/aegis-cli/src/security/rightsPolicy.js)) will be expanded with Windows PowerShell guardrails:

| Category | Forbidden Commands / Cmdlets (Blocked with `ACCESS_DENIED`) |
| :--- | :--- |
| **Denied Right 1 (File Writes)** | `Set-Content`, `Add-Content`, `Out-File`, `>`, `>>`, `New-Item -ItemType File`, `Copy-Item`, `Move-Item`, `echo ... >`, `notepad`, `vim` |
| **Denied Right 2 (Permissions)** | `icacls`, `takeown`, `Set-Acl`, `Grant-Permission`, `Revoke-Permission`, `attrib +r/-r` |
| **Denied Right 3 (Deletions)** | `Remove-Item`, `ri`, `del`, `erase`, `rmdir`, `rd`, `Clear-Content` |
| **Denied Right 4 (Unmanaged Root/Admin)** | `runas`, `Start-Process -Verb RunAs`, `net user ... /add`, `net localgroup administrators ... /add` |

#### 3.3 Read-Only Inspection Cmdlets (Permitted)
SecOps engineers and collectors can execute read-only audit commands:
- **Registry Baselines:** `Get-ItemProperty -Path 'HKLM:\System\CurrentControlSet\Services\...'`
- **Security Audit Policy:** `auditpol /get /category:*`
- **Local Security DB:** `SecEdit /export /cfg output.inf /areas SECURITYPOLICY` (read-only buffer)
- **Services & OS:** `Get-Service`, `Get-HotFix`, `Get-Process`, `Get-NetFirewallRule`, `Get-LocalUser`

#### 3.4 Windows Target Simulation Container
Deploy an automated lightweight Windows SSH/WinRM test container in `docker-compose.yml` (`aegis-win-server`) configured with PowerShell Core, pre-seeded CIS Windows Server benchmarks, and test drift baselines.

---

### Workstream 4: End-to-End Synthetic Integration & Resilience Testing

#### 4.1 Synthetic Lifecycle Workflow
Create an end-to-end integration test runner in `backend/tests/synthetic-lifecycle.test.js`:
1. **Asset Onboarding:** Registers `test-synthetic-linux` via `asset-service`.
2. **Policy Binding:** Associates CIS Ubuntu Linux 18.04 benchmark via `policy-service`.
3. **Scan Dispatch:** Initiates assessment via Gateway (`POST /api/v1/scans`), verifies RabbitMQ message flow to `scm.scan.jobs`.
4. **Collector Execution:** Verifies collector leases job, runs assertions over SSH, and publishes evidence.
5. **Drift & Finding Scoring:** Confirms `finding-service` calculates $R(f) = C_{\text{asset}} \times S_{\text{control}} \times E_{\text{exposure}}$.
6. **Remediation Plan Generation:** `remediation-service` creates plan, executes pre-flight snapshot, and generates inverse rollback.
7. **Remediation Execution:** Executes remediation against target node.
8. **Verification Scan:** Automatically re-audits target and verifies drift is eliminated.
9. **Tamper Ledger Verification:** Queries `audit-service` and cryptographically verifies the SHA-256 Merkle chain from asset registration through remediation.

#### 4.2 Chaos & Resilience Test Scenarios
- **RabbitMQ Broker Disconnect:** Injects network drop; asserts collector and orchestrator gracefully back off and reconnect without losing in-flight scan leases.
- **Database Failover:** Asserts services cleanly reconnect to PostgreSQL pools without crashing or hanging requests.
- **Remediation Target Failure:** Simulates command failure on target; verifies immediate execution of inverse rollback script and state transition to `ROLLED_BACK`.

---

## 5. Detailed Step-by-Step Implementation Roadmap

```mermaid
gantt
    title AEGIS SCM Evolution Delivery Roadmap
    dateFormat  YYYY-MM-DD
    section Phase 8A: Infrastructure & Vault
    Docker Compose Vault & Secrets Engine       :done,    p8a1, 2026-10-03, 1d
    @aegis/vault-client Shared Package          :active,  p8a2, 2026-10-04, 1d
    VaultResolver Upgrade in CLI & Services     :         p8a3, 2026-10-05, 1d
    section Phase 8B: Windows WinRM Support
    RightsPolicy Windows Command Perimeter      :         p8b1, 2026-10-06, 1d
    WinRmSession Transport Implementation       :         p8b2, 2026-10-07, 1d
    CLI Windows Interactive Support & Probing   :         p8b3, 2026-10-08, 1d
    section Phase 8C: Remediation Service Core
    Database Migrations & remediation_db Setup  :         p8c1, 2026-10-09, 1d
    remediation-service REST APIs & Contracts   :         p8c2, 2026-10-10, 1d
    RabbitMQ scm.remediation.* Queues           :         p8c3, 2026-10-11, 1d
    section Phase 8D: Closed-Loop Worker & Rollback
    Preflight Snapshot & Diff Generator         :         p8d1, 2026-10-12, 1d
    Idempotent Playbook Runner & Rollback Engine:         p8d2, 2026-10-13, 1d
    Post-Remediation Verification Loop          :         p8d3, 2026-10-14, 1d
    section Phase 8E: CLI & UI Integration
    CLI aegis remediate Command Suite           :         p8e1, 2026-10-15, 1d
    Diagnostic Tracing for Remediation Stages   :         p8e2, 2026-10-16, 1d
    Frontend Remediation Hub Console View       :         p8e3, 2026-10-17, 1d
    section Phase 8F: Qualification & Handoff
    End-to-End Synthetic Lifecycle Test Suite  :         p8f1, 2026-10-18, 1d
    Chaos Fault Injection & Resilience Testing  :         p8f2, 2026-10-19, 1d
    Documentation, Decision Log & Final Handoff :         p8f3, 2026-10-20, 1d
```

---

## 6. Verification, DoD & Acceptance Criteria Matrix

| Deliverable | Acceptance Criteria / Definition of Done | Target Metric |
| :--- | :--- | :---: |
| **`remediation-service`** | Standalone container, non-root `USER 10001:10001`, `/health/live`, `/health/ready`, `/metrics`, RFC 7807 errors. | 100% Pass |
| **Pre-Flight Snapshot Engine** | Captures SHA-256 hashed configuration files and generates exact inverse rollback scripts prior to execution. | Zero unbacked changes |
| **Post-Remediation Verification** | Automatically schedules assessment scan; updates finding status to `RESOLVED` only upon confirmed compliance pass. | 0 False Positives |
| **HashiCorp Vault Server** | Containerized Vault running in Docker Compose with AppRole auth, dynamic TTL leases, and lease revocation. | 0 Plaintext Secrets |
| **Windows WinRM Transport** | CLI and collector execute read-only PowerShell commands over WinRM while strictly blocking the 4 denied rights. | 100% Policy Interception |
| **CLI Remediation & Diagnostics** | `aegis remediate --plan <id> --trace` renders step-by-step telemetry (what, where, how) across all remediation stages. | 100% Trace Coverage |
| **Monorepo Test Suite** | All new unit and integration suites passing cleanly across `backend/`. | > 150 Tests (100% Pass) |
| **Documentation & Handoff** | Complete updates to `docs/decision.md` (ADR log), `docs/rule.md`, `docs/srs.md`, `docs/report.md`. | Full Sync |

---

## 7. Recommended Immediate Action

To initiate execution of this Master Plan:
1. **Phase 8A Step 1:** Add HashiCorp Vault server container to `docker-compose.yml` with initialization scripts (`init-vault.sh`) and create `@aegis/vault-client` shared package.
2. **Phase 8C Step 1:** Initialize `remediation-service` scaffolding under `backend/apps/remediation-service` with `0001_create_remediation_schema.sql` database migration.
3. Synchronize `docs/decision.md` with active Phase 8 sprint milestones.
