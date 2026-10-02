# AEGIS SCM — Software Requirements Specification (SRS)

> **Document Version:** 2.1  
> **Status:** Authoritative Engineering Specification  
> **Target Scope:** Backend Microservices Architecture, APIs, Data Models & Formulations  

---

## 1. System Scope & Interface Architecture

The AEGIS SCM backend is organized into autonomous microservices communicating synchronously via versioned REST APIs (exposed through an API Gateway / BFF) and asynchronously via a Message Broker (RabbitMQ / NATS).

```text
                               +---------------------+
                               | Client / Frontend   |
                               +----------+----------+
                                          | HTTPS
                                          v
                               +---------------------+
                               |     API Gateway     |
                               |    (BFF Router)     |
                               +----------+----------+
                                          | Internal REST / gRPC
        +------------------+--------------+--------------+------------------+
        |                  |                             |                  |
        v                  v                             v                  v
+---------------+  +----------------+            +---------------+  +---------------+
| Asset Service |  | Policy Service |            | Assessment Svc|  | Finding Svc   |
+-------+-------+  +-------+--------+            +-------+-------+  +-------+-------+
        |                  |                             |                  |
    asset_db           policy_db                         v              finding_db
                                                 +---------------+
                                                 | Message Broker|
                                                 | (RabbitMQ)    |
                                                 +-------+-------+
                                                         |
                                                         v
                                                 +---------------+
                                                 | Job           |
                                                 | Orchestrator  |
                                                 +-------+-------+
                                                         |
                                                    mTLS | gRPC
                                                         v
                                                 +---------------+
                                                 | Collector(s)  |
                                                 +---------------+
```

---

## 2. Comprehensive Functional Requirements Traceability

### 2.1 API Gateway & IAM (`api-gateway`)
- **FR-GW-001 (Unified Entry Point):** Expose public `/api/v1/*` endpoints; route incoming client requests to respective internal backend services.
- **FR-GW-002 (Authentication & Token Validation):** Validate inbound JWT bearer tokens, check signature validity, claims, and expiration. Reject unauthenticated requests with `401 Unauthorized`.
- **FR-GW-003 (Role-Based Access Control):** Enforce RBAC rules (`Admin`, `SecOps`, `AssetOwner`, `Auditor`) at the route level. Reject unauthorized actions with `403 Forbidden`.
- **FR-GW-004 (Correlation Tracking):** Inject or propagate `X-Correlation-ID` HTTP header across every outbound microservice request.
- **FR-GW-005 (Rate Limiting):** Protect internal services with token-bucket rate limiting per IP / API client.
- **FR-IAM-001 (Server-Side Scope):** Enforce server-side role/action/object scope across all APIs, jobs, and exports.
- **FR-IAM-002 (Federated SSO):** Support OIDC / OAuth2 token exchange with enterprise IdPs (Keycloak).
- **FR-IAM-003 (Privileged MFA):** Support TOTP MFA challenges for privileged configuration modifications.
- **FR-IAM-004 (Separation of Duties - SoD):** Programmatically prevent requestors from approving their own exceptions or waivers.

### 2.2 Asset Inventory (`asset-service`)
- **FR-AST-001 (Asset Inventory CRUD):** Create, read, update, and soft-delete assets (hostname, IP/FQDN, OS type, environment, network zone, criticality tier).
- **FR-AST-002 (Bulk Import):** Support CSV/JSON asset ingestion with per-row validation and deduplication.
- **FR-AST-003 (Grouping & Tagging):** Support static groups and dynamic rule-based tag queries.
- **FR-AST-004 (Lifecycle Management):** Support `ACTIVE`, `INACTIVE`, `SUSPENDED`, and `DECOMMISSIONED` states; preserve audit history upon asset retirement.
- **FR-AST-005 (Credential References):** Store only URI references to secrets (e.g. `vault://secret/prod/linux-ssh`), never plaintext passwords or private keys.

### 2.3 Policy & Benchmark Governance (`policy-service`)
- **FR-POL-001 (Policy Authoring):** Support creation and editing of policy drafts via UI/API with strict RBAC.
- **FR-POL-002 (Immutable Versions):** Published policies must be immutable. Modifications require creating a new semantic version (`v1.1.0`).
- **FR-POL-003 (Control Definitions):** Define technical controls: `controlId`, platform (`linux`, `windows`, `database`), command assertion, operator, expected value, and severity (`low`, `medium`, `high`, `critical`).
- **FR-POL-004 (Compliance Crosswalks):** Map controls to industry frameworks: CIS Controls v8, NIST SP 800-53 Rev 5, PCI-DSS 4.0, and ISO/IEC 27001:2022.
- **FR-POL-005 (Pre-Packaged Libraries):** Seed industry baselines (CIS Linux L1/L2, CIS Windows Server 2019/2022, CIS PostgreSQL).

### 2.4 Assessment & Scan Orchestration (`assessment-service` & `job-orchestrator`)
- **FR-SCN-001 (Ad-Hoc & Targeted Scans):** Trigger scans by single asset, asset group, or compliance policy.
- **FR-SCN-002 (Scheduled Assessments):** Cron-based scheduling with timezone and DST awareness.
- **FR-SCN-003 (Asynchronous Job Dispatch):** Resolve target assets and policy controls, generate scan jobs, and publish to the message broker.
- **FR-SCN-004 (Truthful State Machine):** Track job state: `PENDING` $\to$ `QUEUED` $\to$ `RUNNING` $\to$ `COMPLETED` / `FAILED` / `CANCELLED`.
- **FR-SCN-005 (Classified Retries):** Retry transient network failures with exponential backoff (max 3 attempts); route unrecoverable failures to Dead-Letter Queue (DLQ).
- **FR-SCN-006 (Concurrency & Backpressure):** Enforce per-zone and global concurrency limits to prevent resource exhaustion on managed hosts.
- **FR-SCN-007 (Evidence Hashing):** Require SHA-256 integrity hash for all raw collector outputs.

### 2.5 Execution Plane (`collector`)
- **FR-COL-001 (Outbound-Only Connectivity):** Connect outbound to the control plane. Reject all inbound connections from public networks.
- **FR-COL-002 (Protocol Adapters):** Support SSH (Linux) and WinRM (Windows) over non-root unprivileged service accounts.
- **FR-COL-003 (Secret Resolution):** Ephemerally resolve target credentials from Vault at scan execution time; wipe secrets from memory immediately after execution.
- **FR-COL-004 (Structured Evidence Output):** Return standardized JSON evidence envelopes containing return code, stdout, execution time, and checksum.

### 2.6 Findings, Risk & Drift Surveillance (`finding-service`)
- **FR-RSK-001 (Deterministic Evaluation):** Compare returned evidence against policy control rules to determine status (`PASS`, `FAIL`, `ERROR`).
- **FR-RSK-002 (Deterministic Risk Scoring):** Calculate finding risk dynamically based on asset criticality, control severity, and network exposure.
- **FR-RSK-003 (Deduplication & Idempotency):** Deduplicate findings by `asset_id` + `control_id` + `policy_version_id`.
- **FR-RSK-004 (Finding State Machine):** Enforce valid state transitions: `OPEN` $\to$ `UNDER_REVIEW` $\to$ `EXCEPTION_GRANTED` $\to$ `FIXED_PENDING_VALIDATION` $\to$ `CLOSED`.
- **FR-RSK-005 (SLA Tracking):** Calculate resolution SLAs based on severity (Critical: 48h, High: 7d, Medium: 30d, Low: 90d).
- **FR-RSK-006 (Configuration Drift Engine):** Track configuration deviations against baseline snapshots; compute weekly drift velocity and deviation percentages.

### 2.7 Automated Push Remediation
- **FR-REM-001 (Playbook Generation):** Dynamically synthesize remediation playbooks in three formats:
  - **Ansible Playbook (`.yml`)**: Idempotent tasks with pre-flight checks and rollback directives.
  - **POSIX Shell Script (`.sh`)**: Hardened Bash scripts with `set -euo pipefail`.
  - **PowerShell Script (`.ps1`)**: Native cmdlets (`Set-ItemProperty`).
- **FR-REM-002 (Dry-Run Mode):** Simulate remediation actions safely without modifying target parameters.
- **FR-REM-003 (Live Push Execution):** Dispatch remediation directly to target hosts, verify return code 0, and transition finding to `fixed_pending_validation`.
- **FR-REM-004 (Mandatory Re-Validation):** Finding cannot be closed until an automated scan re-validates compliant status.

### 2.8 Risk Exceptions & Waivers
- **FR-EXC-001 (Scoped Exceptions):** Allow asset custodians to submit exception requests for specific findings.
- **FR-EXC-002 (Mandatory Metadata):** Require business justification, compensating controls, expiration date, and risk owner.
- **FR-EXC-003 (SoD Approvals):** Prevent self-approvals; enforce distinct approval from designated Risk Approvers.
- **FR-EXC-004 (Expiration Daemon):** Automatically expire waivers when end-date is reached; return findings to `OPEN`.

### 2.9 Auditability & Reporting (`audit-service`)
- **FR-AUD-001 (Tamper-Evident Ledger):** Ingest append-only audit events with cryptographic SHA-256 chaining.
- **FR-RPT-001 (Executive Dashboard):** Real-time compliance %, drift velocity, and open findings.
- **FR-RPT-002 (Attestation Exports):** Generate signed PDF/CSV compliance attestation reports with full provenance.

---

## 3. REST API Contracts & Payload Schemas

### 3.1 Authentication: `POST /api/v1/auth/login`
- **Request Body:**
  ```json
  {
    "username": "security.admin",
    "password": "ChangeMe123!"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "data": {
      "access_token": "eyJhbGciOi...",
      "token_type": "Bearer",
      "expires_in": 3600,
      "user": {
        "id": "00000000-0000-0000-0000-000000000001",
        "username": "security.admin",
        "display_name": "Security Administrator",
        "roles": ["Security Admin"],
        "permissions": ["*"]
      }
    },
    "meta": { "correlationId": "corr-4a8f9b20-1a73" }
  }
  ```

### 3.2 Configuration Drift Summary: `GET /api/v1/drift`
- **Response (200 OK):**
  ```json
  {
    "data": {
      "summary": {
        "total_monitored_assets": 120,
        "drifted_assets_count": 14,
        "compliant_assets_count": 106,
        "critical_drift_assets_count": 2,
        "system_drift_percentage": 11.67,
        "compliance_rate": 88.33,
        "drift_velocity_per_week": 1.45
      },
      "top_drifted_assets": [
        {
          "id": "asset-7c91",
          "hostname": "prod-linux-01",
          "environment": "prod",
          "criticality": "high",
          "technology_type": "linux",
          "open_findings_count": 3,
          "critical_findings_count": 1,
          "drift_status": "DRIFTED"
        }
      ],
      "top_drifted_controls": [
        {
          "control_code": "CIS-LNX-SSH-01",
          "title": "SSH Disable Root Login",
          "severity": "critical",
          "drifted_instances": 4
        }
      ]
    },
    "meta": { "correlationId": "corr-4a8f9b20-1a73" }
  }
  ```

### 3.3 Asset Drift Deviation Diff: `GET /api/v1/assets/:id/drift`
- **Response (200 OK):**
  ```json
  {
    "data": {
      "asset": { "id": "asset-7c91", "hostname": "prod-linux-01" },
      "drift_posture": {
        "drift_score": 25.0,
        "open_drift_count": 1,
        "critical_drift_count": 1
      },
      "drifted_controls": [
        {
          "finding_id": "fnd-84920",
          "control_code": "CIS-LNX-SSH-01",
          "title": "SSH Disable Root Login",
          "severity": "critical",
          "expected_state": { "PermitRootLogin": "no" },
          "current_state": { "PermitRootLogin": "yes" },
          "remediation_snippet": "sed -i 's/^PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config"
        }
      ]
    },
    "meta": { "correlationId": "corr-4a8f9b20-1a73" }
  }
  ```

### 3.4 Multi-Framework Compliance Matrix: `GET /api/v1/compliance/matrix`
- **Response (200 OK):**
  ```json
  {
    "data": {
      "timestamp": "2026-09-30T12:00:00Z",
      "frameworks": [
        {
          "name": "CIS",
          "version": "v8",
          "total_controls": 26,
          "passed_controls": 24,
          "failed_controls": 2,
          "compliance_percentage": 92.3,
          "controls": [
            {
              "control_id": "ctrl-001",
              "framework_control_id": "5.2.8",
              "control_code": "CIS-LNX-SSH-01",
              "title": "SSH Disable Root Login",
              "severity": "critical",
              "mapping_strength": "direct",
              "status": "compliant"
            }
          ]
        },
        {
          "name": "NIST",
          "version": "SP 800-53 Rev 5",
          "total_controls": 26,
          "passed_controls": 24,
          "failed_controls": 2,
          "compliance_percentage": 92.3
        }
      ]
    },
    "meta": { "correlationId": "corr-4a8f9b20-1a73" }
  }
  ```

### 3.5 Remediation Generation & Dispatch
- **Generate Script:** `GET /api/v1/findings/:id/remediation-script`
- **Execute Fix:** `POST /api/v1/findings/:id/remediate`
  ```json
  { "dry_run": false }
  ```
- **Bulk Fix:** `POST /api/v1/findings/bulk-remediate`
  ```json
  { "finding_ids": ["fnd-84920", "fnd-84921"] }
  ```

---

## 4. Mathematical Formulations

### 4.1 System Drift Rate
Measures the overall baseline degradation of monitored infrastructure:
$$\text{Drift Rate} = \left( \frac{N_{\text{drifted}}}{N_{\text{monitored}}} \right) \times 100$$
Where $N_{\text{drifted}}$ is the number of assets possessing at least one active, non-excepted finding, and $N_{\text{monitored}}$ is the total active inventory count.

### 4.2 Drift Velocity (% / week)
Quantifies configuration entropy over time:
$$\Delta_{\text{drift}} = \left( \frac{\text{Drift Rate}(t_2) - \text{Drift Rate}(t_1)}{t_2 - t_1} \right) \times 7$$
Where $t_2 - t_1$ is the evaluation interval in days. A positive velocity indicates worsening infrastructure posture.

### 4.3 Deterministic Finding Risk Score
Every finding is scored between $1.0$ and $100.0$:
$$R(f) = C_{\text{asset}} \times S_{\text{control}} \times E_{\text{exposure}}$$
- **$C_{\text{asset}}$ (Asset Criticality):** Tier 0 (Domain Controller/DB) = 4.0, Tier 1 = 3.0, Tier 2 = 2.0, Tier 3 = 1.0.
- **$S_{\text{control}}$ (Control Severity):** Critical = 2.5, High = 2.0, Medium = 1.5, Low = 1.0.
- **$E_{\text{exposure}}$ (Network Exposure):** Public DMZ = 1.5, Internal LAN = 1.0, Isolated VLAN = 0.8.

---

## 5. Normalized Relational Schema Dictionary (16 Entities)

| Entity Name | Primary Key | Foreign Keys | Domain | Description |
| :--- | :--- | :--- | :--- | :--- |
| `policies` | `id (UUID)` | None | Policy | Master benchmark definitions (e.g. CIS Linux Server Benchmark). |
| `policy_versions` | `id (UUID)` | `policy_id` | Policy | Immutable versioned releases (`v1.0.0`, `v2.0.0`) with status (`draft`, `published`, `deprecated`). |
| `controls` | `id (UUID)` | `policy_version_id` | Policy | Concrete technical checks (`control_code`, assertion logic, expected JSONB, remediation script). |
| `framework_mappings` | `id (UUID)` | `control_id` | Policy | Multi-framework crosswalk mappings (CIS v8, NIST SP 800-53, PCI-DSS, ISO 27001). |
| `assets` | `id (UUID)` | None | Asset | Monitored targets (hostname, IP/FQDN, OS type, environment, zone, criticality, credential ref). |
| `asset_groups` | `id (UUID)` | None | Asset | Static or dynamic query-based target collections. |
| `asset_group_memberships`| `id (UUID)` | `asset_id`, `group_id` | Asset | Mapping between individual assets and asset groups. |
| `scan_jobs` | `id (UUID)` | `policy_version_id`, `asset_id` | Assessment | Asynchronous inspection tasks dispatched to collectors. |
| `scan_results` | `id (UUID)` | `scan_job_id` | Assessment | Execution metadata (start time, completion time, collector ID, return status). |
| `evidence` | `id (UUID)` | `scan_result_id`, `control_id` | Assessment | Raw stdout output, exit code, and cryptographic SHA-256 hash. |
| `findings` | `id (UUID)` | `asset_id`, `control_id` | Finding | Detected compliance deviations (`PASS`, `FAIL`, `ERROR`, `DRIFT`, `FIXED`). |
| `exception_requests` | `id (UUID)` | `finding_id`, `requestor_id` | Governance | Waiver requests with business justifications, compensating controls, and expiry dates. |
| `exception_approvals`| `id (UUID)` | `exception_id`, `approver_id` | Governance | Approvals enforcing Segregation of Duties (preventing self-approval). |
| `audit_events` | `id (UUID)` | `actor_id` | Audit | Immutable, append-only log of all system mutations and access events. |
| `baseline_snapshots` | `id (UUID)` | `asset_id` | Finding | Point-in-time compliant configuration snapshots used for differential drift tracking. |
| `users` | `id (UUID)` | None | IAM | User accounts, credentials, MFA secrets, and role assignments. |

---

## 6. Non-Functional Requirements (NFRs)

- **Performance:** API Gateway p95 latency $< 50\text{ ms}$; support 1,000 concurrent asset scans without degrading control plane responsiveness.
- **Security:** Non-root execution (`USER 10001:10001`); mTLS inter-service encryption; zero plaintext secrets in databases (Vault URI references only).
- **Fault Tolerance:** Idempotent message consumers; exponential backoff retries with Dead-Letter Queues (DLQ); graceful `SIGTERM` draining within 30 seconds.
- **Observability:** Structured JSON logs with `X-Correlation-ID` tracing; Prometheus `/metrics`; `/health/live` and `/health/ready` probes.
