# AEGIS SCM — Enterprise 100% Master Execution Plan
## Systematic Module-by-Module Blueprint: Domain 1 through Domain 10

> **Document Status:** Authoritative Architectural Implementation Blueprint  
> **Target Standard:** 100.0% Enterprise SCM Capability Coverage (159 of 159 criteria satisfied)  
> **Benchmark Specifications:** [`docs/scm_enterprise_checklist_and_gap_analysis.md`](file:///d:/Aegis%20SCM/docs/scm_enterprise_checklist_and_gap_analysis.md), [`docs/rule.md`](file:///d:/Aegis%20SCM/docs/rule.md), [`docs/decision.md`](file:///d:/Aegis%20SCM/docs/decision.md)  
> **Active Baseline:** 121/159 complete (76.1%), All 9 Microservices Live & Healthy, 151/151 Monorepo Tests Passing (100%), 27/27 CLI Tests Passing  

---

## 1. Executive Summary & Domain Completion Matrix

To elevate **AEGIS SCM** from a 76.1% compliance platform into a 100.0% tier-one commercial enterprise product matching and exceeding *Qualys Policy Compliance, Tenable.io CS, Tripwire Enterprise, Tanium Comply, and Wiz*, this Master Execution Plan establishes the sequential, uncompromising engineering roadmap across all 10 functional domains.

In strict adherence to **Rule 10** and the **11 Golden Rules** in [`docs/rule.md`](file:///d:/Aegis%20SCM/docs/rule.md), **no shortcuts will be taken, no mock-only stubs will replace functional engines, and no pre-commit gates will be bypassed**. Every module will be driven to 100% completion one by one before proceeding to the next.

### Sequential Domain Execution Plan

| # | Enterprise SCM Domain | Current % | Current / Total | Target % | Target / Total | Delta (+Items) | Execution Gate & Deliverables |
| :-: | :--- | :-: | :-: | :-: | :-: | :-: | :--- |
| **1** | **Fleet Discovery, Asset Inventory & Scope** | **60.0%** | 9 / 15 | **100.0%** | 15 / 15 | **+6 items** | Windows Server AD metadata, Cloud CSPM discovery (AWS/Azure/GCP), K8s node discovery, Network appliance profiles, Ephemeral auto-pruning, CMDB bi-directional sync (ServiceNow/Jira). |
| **2** | **Transport & Zero-Trust Execution Plane** | **88.9%** | 16 / 18 | **100.0%** | 18 / 18 | **+2 items** | Native WinRM PSRP transport (:5985/:5986), PowerShell AST Zero-Mutation perimeter blocking file write/delete/chmod cmdlets. |
| **3** | **Policy, Benchmark & Regulatory Governance** | **66.7%** | 12 / 18 | **100.0%** | 18 / 18 | **+6 items** | Open Policy Agent (OPA/Rego) Wasm engine, SCAP/XCCDF XML parser, DISA STIG libraries, Visual policy builder, Formal Exception/Waiver state machine, Benchmark drift notifier. |
| **4** | **Assessment Scheduling & Brokered Orchestration** | **81.3%** | 13 / 16 | **100.0%** | 16 / 16 | **+3 items** | Recurring Cron scan scheduling in `assessment_db`, Distributed collector mesh clustering, Adaptive network bandwidth throttling. |
| **5** | **Evidence Evaluation, Drift & Risk Scoring** | **75.0%** | 12 / 16 | **100.0%** | 16 / 16 | **+4 items** | Graph-based toxic combination & attack path analyzer, Real-time eBPF/auditd file drift watcher, Automated baseline auto-discovery, False positive suppression engine. |
| **6** | **Closed-Loop Remediation & Rollback Engine** | **75.0%** | 12 / 16 | **100.0%** | 16 / 16 | **+4 items** | Asynchronous `remediationWorker.js` subscribing to `scm.remediation.jobs`, Preflight snapshot engine, Automatic post-remediation scan loop, Automated rollback on verification failure, 5% canary fleet rollout. |
| **7** | **Immutable Cryptographic Audit Ledger** | **91.7%** | 11 / 12 | **100.0%** | 12 / 12 | **+1 item** | External RFC 3161 Trusted Timestamping Notarization (TSA client) and blockchain digest attestation. |
| **8** | **Enterprise Identity & Ecosystem Integrations** | **28.6%** | 4 / 14 | **100.0%** | 14 / 14 | **+10 items** | Enterprise SSO/OIDC (Okta/Entra ID/Keycloak), RBAC/ABAC claims on Gateway, ServiceNow Change Request gate, Jira ticket sync, SIEM CEF/Syslog streamer, Duo 2FA push gate, ChatOps Slack/Teams, PagerDuty, SCIM 2.0. |
| **9** | **Operator CLI, Workbench & Observability** | **94.4%** | 17 / 18 | **100.0%** | 18 / 18 | **+1 item** | OpenTelemetry distributed tracing SDK across all 9 services with Jaeger/Zipkin OTLP export and CLI visualizer. |
| **10**| **Deployment Hardening, Parity & Data Isolation** | **93.8%** | 15 / 16 | **100.0%** | 16 / 16 | **+1 item** | Production Kubernetes Helm Charts (`deployments/helm/aegis-scm`), Kustomize overlays, HPAs, and PodDisruptionBudgets. |
| **TOTAL** | **Comprehensive Enterprise SCM Platform** | **76.1%** | **121 / 159** | **100.0%** | **159 / 159** | **+38 items** | **100% Enterprise SCM Coverage — Commercial Grade** |

---

## 2. Global Architectural Guardrails (`docs/rule.md` Compliance)

Every stage of implementation across all 10 modules must pass through the procedural gates and pre-commit failure conditions codified in [`docs/rule.md`](file:///d:/Aegis%20SCM/docs/rule.md):

```mermaid
flowchart TD
    G1["Rule 1: Inspect First & Baseline Check"] --> G2["Rule 2: Database-per-Service Isolation"]
    G2 --> G3["Rule 3: Single Container Image Everywhere"]
    G3 --> G4["Rule 4: Outbound-Only Execution Plane"]
    G4 --> G5["Rule 5: Zero Secrets & Ephemeral Memory Zeroing"]
    G5 --> G6["Rule 6: Expand / Migrate / Contract Schema"]
    G6 --> G7["Rule 7: Non-Root Execution (USER 10001:10001)"]
    G7 --> G8["Rule 8: Observability (live, ready, metrics, correlationId)"]
    G8 --> G9["Rule 9: 30s Graceful Shutdown Handling"]
    G9 --> G10["Rule 10: Mandatory Living Handoff & ADR Logging"]
    G10 --> G11["Rule 11: Mandatory CLI Parity & Step-by-Step Tracing"]
```

### Pre-Commit Failure Conditions (Zero-Tolerance)
An agent's task is considered **FAILED** and must be rolled back or corrected if:
1. Direct cross-database queries or shared SQL joins are introduced between microservice stores.
2. Direct SSH or WinRM connections are initiated from the API Gateway or web console (bypassing collectors and remediation workers).
3. Plaintext credentials, private keys, or API tokens are hardcoded or written to persistent tables.
4. Container images execute as `root` (`UID 0`).
5. Unit or integration tests fail or are omitted for new endpoints or capabilities.
6. A microservice fails to implement `/health/live` and `/health/ready`.
7. `docs/decision.md` is left unmodified after completing substantive work.
8. The session response omits the standardized 3-part handoff summary.
9. Backend microservice features are introduced without synchronizing the `@aegis/cli` tool and step-by-step diagnostic observability.

---

## 3. Granular Module-by-Module Execution Specifications

---

### MODULE 1: Fleet Discovery, Asset Inventory & Scope Management
**Current: 60.0% (9/15) $\longrightarrow$ Target: 100.0% (15/15) $\quad [+\text{6 Items}]$**

#### 1.1 Scope & Unfinished Capabilities
- **1.10 Native Windows Server Fleet Support**: Dedicated Windows Server (2016/2019/2022) inventory support with Active Directory domain membership, organizational unit (OU) metadata, and Windows edition tracking.
- **1.11 Cloud Infrastructure Discovery (CSPM Integration)**: Pluggable discovery provider in `asset-service` for AWS EC2, Azure VMs, and GCP Compute Engine via cloud control plane APIs (with local emulated cloud metadata adapters for CI/offline validation).
- **1.12 Kubernetes Node & Cluster Discovery**: Auto-discovery of Kubernetes worker and control plane nodes, container runtime daemon versions (`containerd`, `cri-o`), and cluster API endpoint registration.
- **1.13 Network & Security Appliance Inventory**: Registration and profile tracking for network OS platforms (Cisco IOS-XE, Arista EOS, Palo Alto PAN-OS, Fortinet FortiOS) with device role tagging.
- **1.14 Ephemeral Target Auto-Pruning**: Automated reconciliation daemon in `asset-service` tracking heartbeat TTLs for auto-scaling groups and ephemeral spot instances, marking dormant targets `DECOMMISSIONED` after configurable inactivity windows.
- **1.15 CMDB Bi-Directional Synchronization**: Scheduled import/export synchronization engine linking `asset_db` with ServiceNow CMDB (`cmdb_ci_server`) and Jira Service Management Assets via REST APIs.

#### 1.2 Database Evolution (`asset_db`, Port 5433)
Following Golden Rule 6 (Expand / Migrate / Contract):
- Migration `0003_expand_asset_types_and_metadata.sql`:
  - Add nullable `platform_metadata JSONB DEFAULT '{}'::jsonb` (storing AD domain, cloud provider, instance ID, VPC, K8s cluster name, appliance firmware).
  - Add `asset_type VARCHAR(50) NOT NULL DEFAULT 'SERVER'` (`SERVER`, `WINDOWS_SERVER`, `CLOUD_VM`, `KUBERNETES_NODE`, `NETWORK_APPLIANCE`).
  - Add `lifecycle_state VARCHAR(50) NOT NULL DEFAULT 'ACTIVE'` (`ACTIVE`, `EPHEMERAL`, `STALE`, `DECOMMISSIONED`).
  - Add `last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
- Migration `0004_create_cmdb_sync_records.sql`:
  - Create `cmdb_sync_logs` table tracking external system (`SERVICENOW`, `JIRA`), sync direction (`IMPORT`, `EXPORT`), records synced, and cryptographic execution checksum.

#### 1.3 Implementation Work Packages
1. **Cloud & K8s Discovery Provider (`apps/asset-service/src/discovery/`)**:
   - `cloudDiscoveryProvider.js`: Pluggable discovery engine supporting AWS, Azure, and GCP.
   - `k8sDiscoveryProvider.js`: Kubernetes node inventory discovery reading node specs and container runtime configurations.
   - `cmdbSyncService.js`: Bi-directional synchronization mapping ServiceNow and Jira Assets to `asset_db`.
   - `lifecycleReconciler.js`: Background task auto-pruning expired ephemeral nodes.
2. **API Gateway Endpoints**:
   - `POST /api/v1/assets/discovery/cloud`
   - `POST /api/v1/assets/discovery/k8s`
   - `POST /api/v1/assets/sync/cmdb`
   - `GET /api/v1/assets/lifecycle/stale`
3. **CLI Parity (`@aegis/cli`)**:
   - `aegis discover cloud --provider aws|azure|gcp`
   - `aegis discover k8s --cluster <name>`
   - `aegis cmdb sync --target servicenow|jira`
   - `aegis fleet prune --dry-run`
4. **Testing & Qualification**:
   - Unit tests for all discovery providers, CMDB mapping, and pruning logic.
   - Contract tests for newly exposed REST routes in `asset-service`.

---

### MODULE 2: Transport & Zero-Trust Execution Plane
**Current: 88.9% (16/18) $\longrightarrow$ Target: 100.0% (18/18) $\quad [+\text{2 Items}]$**

#### 2.1 Scope & Unfinished Capabilities
- **2.17 Native Windows WinRM & PowerShell Remoting (PSRP)**: Native WinRM session transport over HTTP (:5985) and HTTPS (:5986) using NTLM and Kerberos authentication in both `collector` and `@aegis/cli`, leasing short-lived Windows admin credentials from HashiCorp Vault (`secret/windows/*`).
- **2.18 PowerShell Command Perimeter Enforcement**: Deep AST / lexical security guardrails intercepting and blocking PowerShell mutation cmdlets:
  - `FILE_WRITE`: `Out-File`, `Set-Content`, `Add-Content`, `Export-Clixml`, `Export-Csv`, `New-Item -ItemType File`, `[IO.File]::WriteAllText`.
  - `PERMISSION_ALTER`: `Set-Acl`, `icacls`, `takeown`.
  - `FILE_DELETE`: `Remove-Item`, `Clear-Content`, `[IO.File]::Delete`.
  - `ROOT_ESCALATION`: `Start-Process -Verb RunAs`, unmanaged PowerShell elevation scripts.
  - Automatically emits `SCM_ACCESS_DENIED_VIOLATION` with command text and caller attribution to `audit-service`.

#### 2.2 Implementation Work Packages
1. **Windows Transport Engine in `@aegis/collector` & `@aegis/cli`**:
   - Implement `backend/apps/aegis-cli/src/transport/winrmSession.js`: Real WinRM/PSRP client wrapping SOAP requests over HTTP(S) with Vault token exchange and ephemeral zeroing.
   - Upgrade `backend/apps/collector/src/adapters/winrmAdapter.js` to full WinRM protocol execution with deterministic fixture fallback when Windows lab hosts are offline.
2. **PowerShell AST Perimeter (`backend/apps/aegis-cli/src/security/powershellPerimeter.js`)**:
   - Tokenizes and analyzes incoming PowerShell commands.
   - Intercepts forbidden cmdlets and aliases (`sc`, `ac`, `del`, `rm`, `ri`, `rni`).
   - Integrates with `RightsPolicy.assertAllowedCommand()` ensuring unified security enforcement across Linux and Windows.
3. **Interactive Windows Shell in `@aegis/cli`**:
   - Interactive prompt `PS aegis@<host>:~$ ` switching to `PS [ADMIN] root@<host>:~# ` upon JIT elevation.
4. **Testing & Qualification**:
   - WinRM unit tests exercising NTLM SOAP envelope creation and response parsing.
   - Perimeter tests validating blocking of all 20+ PowerShell mutation cmdlets and aliases.

---

### MODULE 3: Policy, Benchmark & Regulatory Governance Engine
**Current: 66.7% (12/18) $\longrightarrow$ Target: 100.0% (18/18) $\quad [+\text{6 Items}]$**

#### 3.1 Scope & Unfinished Capabilities
- **3.13 Open Policy Agent (OPA / Rego) Evaluation Engine**: Embed `@open-policy-agent/opa-wasm` declarative Rego evaluation engine into `policy-service` for sub-millisecond, in-process policy assertions.
- **3.14 SCAP / XCCDF / OVAL Benchmark XML Parser**: Automated ingestion engine in `policy-service` parsing official NIST NVD and CIS WorkBench machine-readable XML feeds into `policy_db`.
- **3.15 DISA STIG Benchmark Library**: Dedicated benchmark library and controls seeded in `policy_db` for US Department of Defense Security Technical Implementation Guides (RHEL 8/9 STIG, Ubuntu 22.04 STIG, Windows Server 2022 STIG).
- **3.16 Custom Policy Builder in Web Console**: REST API endpoints enabling security engineers to construct, test, and publish custom baseline checks with live Rego syntax validation.
- **3.17 Formal Exception & Waiver Governance Workflow**: State machine in `policy_db` tracking temporary risk acceptances (`PENDING_APPROVAL` $\to$ `ACTIVE_WAIVER` $\to$ `EXPIRED`), enforcing compensating control documentation, expiration dates, and two-person segregation of duties.
- **3.18 Benchmark Drift & Change Notification**: Event publishing engine emitting `SCM_POLICY_BENCHMARK_UPDATED` whenever a newer benchmark version is imported.

#### 3.2 Database Evolution (`policy_db`, Port 5433)
- Migration `0005_create_waiver_governance_schema.sql`:
  - Create table `policy_waivers` (`id`, `control_id`, `target_id`, `justification`, `compensating_controls`, `requested_by`, `approved_by`, `status`, `valid_from`, `expires_at`, `created_at`).
  - Enforce constraint `requested_by <> approved_by` (Two-person segregation of duties).
- Migration `0006_seed_disa_stig_benchmarks.sql`:
  - Seed official DISA STIG controls for Linux and Windows.

#### 3.3 Implementation Work Packages
1. **Rego Engine (`apps/policy-service/src/rego/`)**:
   - `regoEngine.js`: In-process Rego evaluation with pre-compiled WebAssembly or Rego AST interpreter.
2. **SCAP/XCCDF XML Parser (`apps/policy-service/src/parsers/`)**:
   - `xccdfParser.js`: Parses official CIS and NIST SCAP XML feeds into standardized policy and control models.
3. **Waiver & Exception Service (`apps/policy-service/src/services/waiverService.js`)**:
   - Implements full waiver lifecycle, expiration checks, and compliance score adjustment.
4. **API Gateway & CLI Parity**:
   - `aegis policy rego-eval --control <id> --evidence <json>`
   - `aegis policy import-scap --file <benchmark.xml>`
   - `aegis waiver request --control <id> --asset <id> --reason <text>`
   - `aegis waiver approve --id <waiver_id>`

---

### MODULE 4: Assessment Scheduling, Message Brokering & Orchestration
**Current: 81.3% (13/16) $\longrightarrow$ Target: 100.0% (16/16) $\quad [+\text{3 Items}]$**

#### 4.1 Scope & Unfinished Capabilities
- **4.14 Recurring Cron Scan Schedules**: Automated scheduled sweep engine in `assessment-service` supporting standard 5-field cron syntax (e.g. `0 2 * * *` daily at 02:00 UTC) backed by `assessment_db`, automatically dispatching jobs to RabbitMQ without human intervention.
- **4.15 Distributed Collector Mesh Clustering**: Dynamic zone-aware worker pool clustering in `job-orchestrator`, assigning scan jobs based on target network zone (`dmz`, `staging`, `prod-internal`, `cloud-vpc`) to ensure geographic isolation.
- **4.16 Adaptive Network Bandwidth Throttling**: Token bucket rate limiter limiting concurrent outbound SSH/WinRM connections per target subnet to prevent enterprise WAN congestion and switch buffer bloat.

#### 4.2 Database Evolution (`assessment_db`, Port 5433)
- Migration `0004_create_scan_schedules.sql`:
  - Create table `scan_schedules` (`id`, `name`, `cron_expression`, `policy_id`, `target_group_id`, `network_zone`, `enabled`, `next_run_at`, `last_run_at`, `created_at`).
  - Create index on `next_run_at` where `enabled = true`.

#### 4.3 Implementation Work Packages
1. **Cron Scheduler Engine (`apps/assessment-service/src/scheduler/cronScheduler.js`)**:
   - Evaluates active cron schedules, calculates `next_run_at`, and publishes scan intents to `scm.scan.jobs`.
2. **Zone-Aware Mesh Router (`apps/job-orchestrator/src/mesh/zoneRouter.js`)**:
   - Matches target `network_zone` to registered collector worker capabilities.
3. **Subnet Concurrency Limiter (`apps/job-orchestrator/src/limiter/bandwidthLimiter.js`)**:
   - Per-CIDR concurrent execution semaphore.
4. **API Gateway & CLI Parity**:
   - `aegis schedule create --name <name> --cron "0 2 * * *" --policy <id>`
   - `aegis schedule list`
   - `aegis collectors mesh-status`

---

### MODULE 5: Evidence Evaluation, Configuration Drift & Risk Engine
**Current: 75.0% (12/16) $\longrightarrow$ Target: 100.0% (16/16) $\quad [+\text{4 Items}]$**

#### 5.1 Scope & Unfinished Capabilities
- **5.13 Graph-Based Toxic Combination & Attack Path Analysis**: Correlation graph in `finding-service` linking SCM configuration drift with public IP exposure, open CVE vulnerabilities, and cloud IAM admin privileges to calculate an aggregated **Blast Radius Index ($B_{path}$)**.
- **5.14 Real-Time eBPF / Kernel File Drift Watcher**: Event subscriber in `finding-service` receiving file alteration events from OS kernel monitoring hooks (via `auditd` / simulated eBPF stream) to detect drift instantly without waiting for scheduled batch sweeps.
- **5.15 Automated Baseline Auto-Discovery**: Reverse-engineering engine in `finding-service` that inspects a reference "Golden Master" target host and synthesizes an authoritative CIS-compliant baseline policy JSON/YAML.
- **5.16 False Positive Suppression Engine**: Contextual suppression rule engine allowing security administrators to silence benign environmental variances with regex pattern matching, justification, and mandatory expiration.

#### 5.2 Database Evolution (`finding_db`, Port 5433)
- Migration `0004_create_attack_paths_and_suppressions.sql`:
  - Create table `toxic_combinations` (`id`, `asset_id`, `finding_id`, `cve_id`, `is_public_facing`, `iam_privilege_level`, `blast_radius_score`, `created_at`).
  - Create table `finding_suppressions` (`id`, `control_id`, `asset_pattern`, `reason`, `created_by`, `expires_at`, `created_at`).

#### 5.3 Implementation Work Packages
1. **Graph Risk Analyzer (`apps/finding-service/src/graph/blastRadiusCalculator.js`)**:
   - Computes graph risk: $B_{path} = R(f) \times (1 + \text{PublicFacingWeight}) \times (1 + \text{IAMWeight})$.
2. **Real-Time Kernel Drift Ingester (`apps/finding-service/src/ingest/realtimeDriftIngester.js`)**:
   - Listens to kernel file modification events on AMQP exchange `scm.events`.
3. **Golden Master Baseline Synthesizer (`apps/finding-service/src/baseline/baselineSynthesizer.js`)**:
   - Takes target evidence snapshot and generates a valid policy baseline.
4. **Suppression Engine (`apps/finding-service/src/suppression/suppressionEngine.js`)**:
   - Filters findings against active suppression rules before raising alerts.
5. **API Gateway & CLI Parity**:
   - `aegis drift graph --asset <id>`
   - `aegis baseline auto-discover --target <host>`
   - `aegis findings suppress --control <id> --reason <text>`

---

### MODULE 6: Closed-Loop Remediation & Rollback Safety Engine
**Current: 75.0% (12/16) $\longrightarrow$ Target: 100.0% (16/16) $\quad [+\text{4 Items}]$**

#### 6.1 Scope & Unfinished Capabilities
- **6.13 Asynchronous Remediation Background Worker (`remediationWorker.js`)**: Dedicated autonomous consumer subscribing to `scm.remediation.jobs` to execute remote SSH and WinRM hardening playbooks.
- **6.14 Automatic Post-Remediation Verification Loop**: Worker automatically triggers an on-demand scan via Gateway (`POST /api/v1/scans`) immediately upon playbook completion to mathematically verify compliance before marking `RESOLVED`.
- **6.15 Automated Rollback Trigger on Verification Failure**: If the post-remediation verification scan detects control failure or unexpected drift, the worker automatically runs the pre-compiled inverse rollback script and flags `ROLLED_BACK`.
- **6.16 Canary / Phased Fleet Rollout**: Orchestrates phased rollouts applying remediation playbooks to a 5% canary cohort, validating health and compliance before releasing to the broader fleet.

#### 6.2 Implementation Work Packages
1. **Remediation Background Worker (`apps/remediation-service/src/workers/remediationWorker.js`)**:
   - RabbitMQ consumer leasing remediation jobs from `scm.remediation.jobs`.
   - Ephemeral Vault credential checkout via `@aegis/vault-client`.
   - Preflight state snapshotting & SHA-256 hash attestation.
   - Remote execution via SSH/WinRM.
   - Immediate verification scan trigger via API Gateway (`POST /api/v1/scans`).
   - Automatic inverse rollback execution upon scan failure.
2. **Canary Rollout Orchestrator (`apps/remediation-service/src/canary/canaryOrchestrator.js`)**:
   - Partitions target fleets into 5% canary and 95% main cohorts with automated promotion gates.
3. **API Gateway & CLI Parity**:
   - `aegis remediate apply <plan-id> --canary`
   - `aegis remediate verify <plan-id>`
   - `aegis remediate status <plan-id>`
4. **Testing & Qualification**:
   - End-to-end integration tests simulating successful remediation and failed remediation with automated rollback execution.

---

### MODULE 7: Immutable Cryptographic Audit Ledger & Non-Repudiation
**Current: 91.7% (11/12) $\longrightarrow$ Target: 100.0% (12/12) $\quad [+\text{1 Item}]$**

#### 7.1 Scope & Unfinished Capabilities
- **7.12 External RFC 3161 Trusted Timestamping Notarization**: Dedicated notarization service in `audit-service` submitting Merkle block root hashes to an RFC 3161 compliant Time Stamping Authority (TSA) or public blockchain ledger (OpenTimestamps / Bitcoin testnet), providing verifiable third-party proof of existence and non-repudiation.

#### 7.2 Database Evolution (`audit_db`, Port 5433)
- Migration `0002_create_tsa_notarizations.sql`:
  - Create table `audit_tsa_notarizations` (`id`, `merkle_root_hash`, `tsa_server_url`, `timestamp_token_der`, `notarized_at`, `status`).

#### 7.3 Implementation Work Packages
1. **RFC 3161 Client (`apps/audit-service/src/tsa/rfc3161Client.js`)**:
   - Generates ASN.1 `TimeStampReq` structure with SHA-256 Merkle root hash.
   - Dispatches request via HTTP to TSA server (with built-in local RFC 3161 TSA responder for offline testing).
   - Validates ASN.1 `TimeStampResp` signature and stores cryptographic token.
2. **API Gateway & CLI Parity**:
   - `aegis audit notarize --block <index>`
   - `aegis audit verify-tsa --block <index>`
3. **Testing & Qualification**:
   - Unit tests validating ASN.1 structure creation and timestamp verification.

---

### MODULE 8: Enterprise Identity, Governance & Ecosystem Integrations
**Current: 28.6% (4/14) $\longrightarrow$ Target: 100.0% (14/14) $\quad [+\text{10 Items}]$**

#### 8.1 Scope & Unfinished Capabilities
- **8.5 Enterprise Single Sign-On (SSO / OIDC)**: Corporate IdP authentication middleware in `api-gateway` supporting OpenID Connect (Okta, Azure AD / Microsoft Entra ID, Keycloak, Ping Identity) validating signed JWTs.
- **8.6 Role-Based & Attribute-Based Access Control (RBAC/ABAC)**: Granular permission enforcement (`SecOps-Admin`, `Compliance-Auditor`, `Fleet-Operator`, `Read-Only-Viewer`) bound to JWT claims and evaluated per route.
- **8.7 ServiceNow ITSM Change Request (CR) Integration**: Mandatory validation gate rejecting high-risk elevation or remediation unless linked to an active, approved ServiceNow Change Request (`CHG-xxxxxx`).
- **8.8 Jira Service Management Ticket Integration**: Bi-directional webhook synchronization creating Jira issues on new compliance drift and closing tickets upon verified remediation.
- **8.9 SIEM / SOAR Log Forwarding Engine**: Real-time streaming daemon forwarding security violation events (`SCM_ACCESS_DENIED_VIOLATION`) to Splunk, Datadog, and Elastic via Syslog (RFC 5424) and Common Event Format (CEF) over TLS.
- **8.10 Two-Factor Out-of-Band Push Approval (Dual Authorization)**: Mobile push approval simulation (Duo / Okta Verify) requiring a secondary officer sign-off before unlocking Tier 0 root elevation.
- **8.11 ChatOps Alerting**: Instant notification webhook integration for Slack and Microsoft Teams for critical compliance drifts and SLA breaches.
- **8.12 PagerDuty Incident Escalation**: PagerDuty Events API v2 integration triggering on-call paging for critical Tier 0 asset violations.
- **8.13 Webhook Subscriptions Management**: Customer-managed webhook subscriptions with HMAC-SHA256 signature verification for lifecycle events.
- **8.14 SCIM Directory Synchronization**: SCIM 2.0 REST endpoints (`/scim/v2/Users`, `/scim/v2/Groups`) for automated enterprise user provisioning and de-provisioning.

#### 8.2 Implementation Work Packages
1. **OIDC Auth & RBAC Middleware (`apps/api-gateway/src/middleware/oidcAuth.js`)**:
   - JWT validation, JWKS caching, and role enforcement.
2. **ITSM Gateways (`apps/api-gateway/src/integrations/itsm/`)**:
   - `serviceNowClient.js`: Validates `CHG-xxxxxx` status.
   - `jiraClient.js`: Syncs drift findings with Jira issues.
3. **SIEM Streamer (`packages/logger/src/siemStreamer.js`)**:
   - Formats and forwards CEF and Syslog RFC 5424 streams.
4. **ChatOps & Incident Escalation (`apps/api-gateway/src/integrations/alerts/`)**:
   - `slackTeamsNotifier.js`: Renders rich markdown alert cards.
   - `pagerDutyClient.js`: Dispatches PagerDuty triggers and resolves.
5. **SCIM 2.0 Server (`apps/api-gateway/src/routes/scimRoutes.js`)**:
   - Implements RFC 7644 user and group provisioning.
6. **API Gateway & CLI Parity**:
   - `aegis sso login`
   - `aegis integrations test-siem`
   - `aegis integrations test-itsm --cr CHG-001092`

---

### MODULE 9: Operator Experience, Observability & Developer Tools
**Current: 94.4% (17/18) $\longrightarrow$ Target: 100.0% (18/18) $\quad [+\text{1 Item}]$**

#### 9.1 Scope & Unfinished Capabilities
- **9.18 OpenTelemetry Distributed Tracing**: Complete OpenTelemetry Node.js SDK instrumentation across all 9 microservices, propagating W3C Trace Context (`traceparent`) across HTTP headers and RabbitMQ message properties, with OTLP exporter streaming spans to Jaeger/Zipkin.

#### 9.2 Implementation Work Packages
1. **OTel Instrumentation Package (`packages/telemetry/`)**:
   - Creates shared `@aegis/telemetry` package initializing `@opentelemetry/sdk-node` with auto-instrumentations for HTTP, Express, PostgreSQL (`pg`), and AMQP (`amqplib`).
2. **Distributed Tracing in Docker Compose**:
   - Add `jaeger` all-in-one container on port `16686` (UI) and `4318` (OTLP HTTP).
3. **CLI Distributed Trace Visualizer (`@aegis/cli`)**:
   - `aegis trace inspect <trace-id>`: Queries Jaeger API and displays visual ASCII waterfall diagram of spans across microservices.

---

### MODULE 10: Operational Hardening, Parity & Deployment Resilience
**Current: 93.8% (15/16) $\longrightarrow$ Target: 100.0% (16/16) $\quad [+\text{1 Item}]$**

#### 10.1 Scope & Unfinished Capabilities
- **10.16 Kubernetes Helm Charts & Kustomize Manifests**: Production-grade Kubernetes deployment suite in `deployments/helm/aegis-scm` and `deployments/k8s/`:
  - Complete Helm chart with configurable `values.yaml` for all 9 microservices.
  - Horizontal Pod Autoscalers (HPA) targeting CPU > 75% and memory > 80%.
  - PodDisruptionBudgets (PDB) guaranteeing high availability during cluster upgrades.
  - Kubernetes NetworkPolicies enforcing database-per-service isolation at the CNI layer.
  - Secret provider classes for HashiCorp Vault Kubernetes injection.

#### 10.2 Implementation Work Packages
1. **Helm Chart Suite (`deployments/helm/aegis-scm/`)**:
   - Templates for `Deployment`, `Service`, `ConfigMap`, `HPA`, `PDB`, `NetworkPolicy`, `Ingress`.
2. **Kustomize Overlays (`deployments/k8s/overlays/`)**:
   - Staging and production overlays with environment-specific patches.
3. **Automated Manifest Validation Script**:
   - `npm run validate:k8s`: Runs `helm lint` and schema validation.

---

## 4. Sequential Execution Timeline & Gate Criteria

Execution will proceed sequentially through the 10 modules:

```text
[MODULE 1: Fleet Discovery & Scope] (60.0% -> 100.0%)
       │  - Windows Server, Cloud Discovery, K8s, CMDB Sync, Auto-prune
       │  - Verification: 100% test pass, CLI discover commands qualified
       ▼
[MODULE 2: Transport & Zero-Trust] (88.9% -> 100.0%)
       │  - WinRM PSRP transport, PowerShell AST Zero-Mutation perimeter
       │  - Verification: PowerShell mutation blocking verified, WinRM CLI qualified
       ▼
[MODULE 3: Policy & Governance] (66.7% -> 100.0%)
       │  - OPA/Rego Wasm, SCAP XML parser, DISA STIG, Waiver state machine
       │  - Verification: Rego eval passing, STIG benchmark seeded, Waivers active
       ▼
[MODULE 4: Assessment & Orchestration] (81.3% -> 100.0%)
       │  - Cron scan scheduler, Distributed mesh routing, Bandwidth throttling
       │  - Verification: Automated recurring scan fires, Mesh routing verified
       ▼
[MODULE 5: Evidence & Risk Engine] (75.0% -> 100.0%)
       │  - Graph attack paths, Real-time file drift watcher, Auto-discovery
       │  - Verification: Blast radius calculated, Real-time kernel drift caught
       ▼
[MODULE 6: Closed-Loop Remediation] (75.0% -> 100.0%)
       │  - Asynchronous worker, Post-scan loop, Auto-rollback, Canary rollout
       │  - Verification: End-to-end remediation & automated rollback qualified
       ▼
[MODULE 7: Immutable Audit Ledger] (91.7% -> 100.0%)
       │  - External RFC 3161 Trusted Timestamping Notarization
       │  - Verification: Merkle root TSA signed and verified
       ▼
[MODULE 8: Identity & Integrations] (28.6% -> 100.0%)
       │  - SSO/OIDC, RBAC/ABAC, ServiceNow CR gate, Jira, SIEM CEF, SCIM
       │  - Verification: IdP auth, CR gate rejection, SIEM forwarding verified
       ▼
[MODULE 9: Operator CLI & Observability] (94.4% -> 100.0%)
       │  - OpenTelemetry distributed tracing across all services & Jaeger export
       │  - Verification: Full trace waterfall visible in Jaeger and CLI
       ▼
[MODULE 10: Hardening & Parity] (93.8% -> 100.0%)
       │  - Kubernetes Helm charts, HPAs, PDBs, NetworkPolicies
       │  - Verification: Helm lint passes, K8s manifests qualified
       ▼
[100.0% PLATFORM COMPLETION: 159 / 159 CRITERIA QUALIFIED]
```

---

## 5. Architectural Alignment Questions for the User

Before kicking off execution of Module 1, please review the following design decisions to confirm your preferred direction:

1. **Cloud & CMDB Discovery Strategy (Module 1)**:  
   *Proposed*: Pluggable provider architecture with local-first fixture engines (for 100% offline CI/test qualification) that seamlessly read live cloud API credentials (`AWS_ACCESS_KEY_ID`, `SERVICENOW_INSTANCE_URL`, etc.) if configured in `.env`.  
   *Is this approach approved?*

2. **PowerShell AST Perimeter (Module 2)**:  
   *Proposed*: In-process JavaScript lexer & AST evaluator in `@aegis/cli` and `@aegis/collector` that tokenizes PowerShell commands before dispatch to intercept all file-write, permission-alter, and delete cmdlets/aliases.  
   *Is this approach approved?*

3. **Open Policy Agent Engine (Module 3)**:  
   *Proposed*: Direct in-process `@open-policy-agent/opa-wasm` WebAssembly engine embedded in `policy-service` (guaranteeing sub-millisecond execution with zero external network hops) alongside an optional standalone OPA container in `docker-compose.yml`.  
   *Is this approach approved?*

4. **Identity & IdP Integration (Module 8)**:  
   *Proposed*: OpenID Connect (OIDC) JWT validation middleware in `api-gateway` with a lightweight, built-in mock IdP profile for local development/testing that can point to Okta, Azure AD / Entra ID, or Keycloak in production.  
   *Is this approach approved?*
