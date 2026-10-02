# AEGIS SCM — Decision Log & Active Handoffs

> **Document Purpose:** Living audit record of architectural decisions, completed actions, state transitions, and agent handoffs.  
> **Rule for Agents:** This document **must** be updated whenever an agent completes a task, makes an architectural decision, or performs a session handoff.

---

## 1. Active Handoff State

*Last Updated: 2026-10-02T20:45:00Z*  
*Active Phase:* **Phase 1c: Privileged Root Access & JIT Elevation Workflow [COMPLETED & QUALIFIED]**  
*Overall Status:* **ALL 7 PHASES COMPLETED + FLEET CLI + STRICT SCM SECURITY ENFORCEMENT + PHASE 1c ROOT ELEVATION QUALIFIED**  

### Current Status Summary
- **Phase 1 Microservices Vertical Slice:** Completed and verified (`asset-service` + `api-gateway`).
- **Phase 2 Policy & Benchmark Governance Service:** Completed and verified (`policy-service` + `policy_db` + 26 crosswalks).
- **Phase 3 Asynchronous Message Broker & Assessment Engine:** Completed and verified (`assessment-service` + `job-orchestrator` + RabbitMQ).
- **Phase 4 Outbound Execution Plane & Secure Collector:** Completed and verified (`collector` + `lab-linux` + Vault memory zeroing).
- **Phase 5 Finding, Risk Scoring & Configuration Drift Engine:** Completed and verified (`finding-service` + `finding_db` + risk scoring + drift velocity + tri-format remediation).
- **Phase 6 Cryptographic Tamper-Evident Audit Ledger:** Completed and verified (`audit-service` + `audit_db` + SHA-256 chaining + attestation export).
- **Phase 7 End-to-End System Integration & Frontend Unification:** Completed and verified (11 enterprise console views, Vite reverse proxy).
- **Interactive Fleet CLI Utility (`@aegis/cli`):** Completed and verified (`backend/apps/aegis-cli` + executable binary `bin/aegis.js`). Provides 4-stage operational flow: Fleet discovery & interactive search, System configuration & posture snapshot, Connection authorization gate, and SCM Workbench.
- **Phase 1c Privileged Root Access & JIT Elevation Workflow:** Integrated microservice-governed root access for deep SCM inspection (e.g. `/etc/shadow`, `/etc/sudoers`, audit logs, restricted kernel parameters):
  - Mandatory business justification gate.
  - Ephemeral root secret checkout via Vault (`VaultResolver.resolvePrivilegedRootSecret`) with strict memory zeroing upon demotion or disconnect.
  - Policy Service authorization verification via Gateway (`POST /api/v1/policies/elevation-eligibility`).
  - Tamper-evident Merkle chaining of `SCM_ROOT_PRIVILEGE_ELEVATED` and `SCM_ROOT_PRIVILEGE_DROPPED` events in `audit-service`.
  - Dynamic prompt transformation (`root@<hostname>:~# `) with active elevation banner.
  - Unlocks privileged CIS controls (`CIS-LNX-PW-02`, `CIS-LNX-SUDO-01`).
  - Zero-Mutation Read-Only Invariant strictly preserved even under root mode (file write, delete, chmod guardrails remain active).
- **Monorepo Test Suite:** 128/128 unit and contract integration tests passing cleanly across 21 test suites.

---

## 2. Chronological Decision & Action Log

### [2026-10-02] Action: Phase 1c Privileged Root Access & JIT Elevation Workflow Integration
- **Actor:** Principal Backend Systems Architect Agent
- **Description:** Implemented authorized JIT root privilege elevation in `@aegis/cli` for deep SCM inspection:
  - Integrated `VaultResolver.resolvePrivilegedRootSecret()` requiring mandatory business justification and returning ephemeral root credentials with memory zeroing via `withEphemeralRootCredentials()`.
  - Integrated `GatewayClient.requestRootElevation()` calling `policy-service` for elevation eligibility and committing `SCM_ROOT_PRIVILEGE_ELEVATED` into `audit-service`.
  - Integrated `GatewayClient.recordPrivilegeDropped()` committing `SCM_ROOT_PRIVILEGE_DROPPED` to `audit-service`.
  - Updated `RightsPolicy` (`src/security/rightsPolicy.js`):
    - Differentiates unmanaged backdoor escalations (blocked) from authorized JIT elevation (`elevate`).
    - Enforces that zero-mutation invariants (`FILE_WRITE`, `PERMISSION_MODIFY`, `FILE_DELETE`) remain 100% active even under root elevation.
  - Updated `SshSession` (`src/transport/sshSession.js`):
    - Added `elevate()` and `dropPrivilege()` state toggles.
    - Simulates permission denied for `/etc/shadow` when unprivileged, and unlocks full root inspection outputs when elevated.
  - Updated `ScmWorkbench` (`src/workbench/scmWorkbench.js`):
    - Added interactive `elevate [reason]` and `drop` / `exit-root` commands.
    - Implemented dynamic red prompt switch `root@<hostname>:~# `.
    - Added root-required CIS benchmark checks (`CIS-LNX-PW-02`, `CIS-LNX-SUDO-01`).
  - Updated CLI launcher (`bin/aegis.js`):
    - Added `--elevate` and `--justification <reason>` flags for direct elevated session initiation.
  - Test suite qualification: 128/128 unit & integration tests passing cleanly across 21 test suites.
- **Status:** Complete & Qualified.

### [2026-10-02] Action: SCM Inspection Microservices Integration & Complete Rights Denied Security Enforcement
- **Actor:** Principal Backend Systems Architect Agent
- **Description:** Implemented end-to-end microservices-driven SCM inspection and strict zero-mutation security enforcement:
  - Created Security Guardrails Policy Engine (`src/security/rightsPolicy.js`) intercepting and strictly blocking the 4 denied operational rights:
    1. ❌ **Writing to files:** Intercepts output redirection (`>`, `>>`, `1>`, `2>`, `&>`), piping into writing utilities (`| tee`, `| dd`), file modification utilities (`touch`, `truncate`, `dd`, `install`), copy/move mutations (`cp`, `mv`), stream editors (`sed -i`, `awk -i`), and text editors (`nano`, `vi`, `vim`, `emacs`, `ed`, `pico`).
    2. ❌ **Modifying permissions:** Intercepts permission and ACL modifications (`chmod`, `chown`, `chgrp`, `setfacl`, `chattr`, `fattr`, `icacls`, `cacls`, `attrib`).
    3. ❌ **Deleting files:** Intercepts file deletion utilities (`rm`, `rmdir`, `unlink`, `shred`, `wipe`, `srm`, `del`, `erase`).
    4. ❌ **Direct root SSH login & privilege escalation:** Blocks credential resolution of `root` user in `VaultResolver` (RFC 7807 403 Forbidden), blocks root connections in `SshSession.connect()`, and intercepts shell escalation commands (`sudo su`, `su -`, `su root`, `su`, `sudo -i`, `sudo bash/sh`, `doas su`).
  - Implemented automatic tamper-evident incident recording: any violation outputs a prominent `[ACCESS DENIED: SCM POLICY VIOLATION]` incident block, records the command in the session history with status `ACCESS_DENIED`, and emits a high-priority `SCM_ACCESS_DENIED_VIOLATION` event to the microservices `audit-service`.
  - Integrated SCM Inspection via Microservices Pipeline in `gatewayClient.js` and `scmWorkbench.js`:
    - `scan` / `inspect`: Queries `policy-service` via Gateway for active benchmarks, dispatches assessment scan job to `assessment-service:3003` (`POST /api/v1/scans`), executes inspection controls on target, queries `finding-service:3006` for configuration drift (`/api/v1/drift`) and active vulnerabilities (`/api/v1/findings`), commits cryptographic attestation to `audit-service:3007` (`POST /api/v1/audit/events`), and displays an executive compliance scorecard.
    - `drift`: Queries live configuration drift from `finding-service`.
    - `findings`: Queries open security findings from `finding-service`.
    - `policies`: Queries compliance policies from `policy-service`.
    - `rights`: Displays the active Rights Denied security policy banner.
  - Test suite qualification: 123/123 unit & integration tests passing cleanly across 20 test suites.
- **Status:** Complete & Qualified.

### [2026-10-02] Action: Aegis SCM Interactive Fleet & Device Connection CLI Implementation (`@aegis/cli`)
- **Actor:** Principal Backend Systems Architect Agent
- **Description:** Implemented the purpose-built interactive terminal CLI for SCM operators:
  - Created package `@aegis/cli` at `backend/apps/aegis-cli` with executable `bin/aegis.js`.
  - Implemented Stage 1 Fleet Discovery & Interactive Selector with real-time text filter and table navigation.
  - Implemented Stage 2 System Configuration & Posture Snapshot displaying target endpoint, OS kernel, environment, assigned CIS baseline, compliance score, and active drift findings.
  - Implemented Stage 3 Natural Connection Handshake: streamlined confirmation (`Connect to <host> (<ip>:<port>)? [Y/n]`) with clear handshake progress (`[✓] Vault resolution`, `[✓] Ephemeral credentials`, `[✓] Secure transport`, `[✓] Connected`).
  - Implemented Stage 4 Live Device Shell (`aegis@<hostname>:~$ `) with native pass-through command execution (e.g. `whoami`, `uname -a`, `cat`, `ls`, `ps`, `sysctl`) alongside SCM governance tools (`check`, `scan`, `diff`, `remediate`, `history`, `exit`). Enforced Vault memory zeroing (Rule 5) and cryptographic audit emission (`POST /api/v1/audit/events`).
  - Test suite qualification: 113/113 unit & integration tests passing cleanly across 18 test suites.
- **Status:** Complete & Qualified.

### [2026-10-01] Action: Phase 7 End-to-End System Integration & Frontend Unification
- **Actor:** Principal Backend Systems Architect Agent
- **Description:** Completed full end-to-end integration across all microservices and unified frontend console:
  - Configured Vite reverse proxy in `frontend/vite.config.ts` mapping `/api` to Gateway port 8081.
  - Aligned API client base URL fallback to Gateway port 8081 as defined in ADR-006.
  - Validated clean production bundle compilation with zero TypeScript errors.
  - Verified end-to-end event chain from Asset registration through Policy publish, Scan dispatch, Collector execution, Evidence evaluation, Risk scoring, Drift detection, Remediation generation, to Cryptographic audit attestation.
  - Final monorepo test suite: 105/105 tests passing with 0 failures across 17 test suites.
- **Status:** Complete & Qualified.

### [2026-10-01] Action: Phase 6 Cryptographic Tamper-Evident Audit Ledger Implementation (`audit-service`)
- **Actor:** Principal Backend Systems Architect Agent
- **Description:** Implemented the append-only cryptographic audit ledger microservice:
  - Created `@aegis/audit-service` with isolated `audit_db` database and schema migration `0001_create_audit_events.sql`.
  - Implemented Merkle/blockchain-style SHA-256 chaining with canonical JSON ordering and genesis hash initialization.
  - Implemented transactional append ensuring strict monotonic sequence numbers and tamper immunity.
  - Implemented full chain integrity verification engine (`verifyLedgerIntegrity`) detecting broken links and payload mutations.
  - Implemented regulatory compliance attestation generator (`/api/v1/audit/attestation`) with cryptographic digests.
  - Mounted `/api/v1/audit` in `api-gateway`, added `audit-service` to `docker-compose.yml`, and configured health probes.
  - Test suite qualification: 105/105 unit & integration tests passing cleanly across 17 test suites.
- **Status:** Complete & Qualified.

### [2026-10-01] Action: Phase 5 Finding, Risk Scoring & Configuration Drift Engine Implementation (`finding-service`)
- **Actor:** Principal Backend Systems Architect Agent
- **Description:** Implemented the finding lifecycle, risk scoring, configuration drift, and remediation engine:
  - Created `@aegis/finding-service` with isolated `finding_db` database and migrations (0001-0003).
  - Implemented mathematical risk scoring $R(f) = C_{\text{asset}} \times S_{\text{control}} \times E_{\text{exposure}}$ and SLA tracking.
  - Implemented configuration drift tracking (Drift Rate %, Weekly Velocity %/wk, and granular property diffs).
  - Implemented tri-format push remediation playbook generator (Ansible, Bash, PowerShell) with dry-run simulation mode.
  - Enforced Segregation of Duties on exception approvals (blocking self-approval with RFC 7807 403 Forbidden).
  - Integrated `/api/v1/findings`, `/api/v1/drift`, `/api/v1/exceptions` into `api-gateway` and added to `docker-compose.yml`.
  - Test suite qualification: 90/90 unit & integration tests passing cleanly across 15 test suites.
- **Status:** Complete & Qualified.

### [2026-10-01] Action: Phase 4 Outbound Execution Plane & Secure Collector Implementation (`collector`)
- **Actor:** Principal Backend Systems Architect Agent
- **Description:** Implemented the isolated, outbound-only collector execution plane:
  - Created `@aegis/collector` with transport adapters for SSH (Linux), WinRM (Windows), and Fixtures (deterministic offline CI).
  - Implemented `VaultResolver` with mandatory memory zeroing protocol on ephemeral credentials.
  - Enforced Structured Evidence Contract returning verified SHA-256 integrity hashes on all collector outputs.
  - Configured `collector` and disposable `lab-linux` OpenSSH target in `docker-compose.yml`.
  - Test suite qualification: 56/56 unit & integration tests passing cleanly across 9 test suites.
- **Status:** Complete & Qualified.

### [2026-10-01] Action: Phase 3 Asynchronous Message Broker & Assessment Scheduling Engine Implementation
- **Actor:** Principal Backend Systems Architect Agent
- **Description:** Implemented the message-driven assessment scheduling and leasing tier:
  - Created `@aegis/messaging` shared package establishing the complete AMQP topology (`scm.topic`, `scm.scan.jobs`, `scm.scan.results`, `scm.scan.jobs.dlq`).
  - Implemented `@aegis/assessment-service` with dedicated PostgreSQL database (`assessment_db`), schema migrations 0001-0003, and scan trigger publishing.
  - Implemented `@aegis/job-orchestrator` managing job leasing, heartbeats, exponential backoff retries (max 3), and dead-letter queue routing.
  - Integrated `scanProxyRoutes.js` and dependency checks into `api-gateway`.
  - Configured RabbitMQ and services in `docker-compose.yml`.
  - Test suite qualification: 48/48 unit & integration tests passing cleanly across 8 test suites.
- **Status:** Complete & Qualified.

### [2026-10-01] Action: Phase 2 Policy & Benchmark Governance Microservice Implementation (`policy-service`)
- **Actor:** Principal Backend Systems Architect Agent
- **Description:** Implemented the authoritative policy, benchmark, and regulatory crosswalk microservice:
  - Created `@aegis/policy-service` with dedicated PostgreSQL database (`policy_db`).
  - Authored database migrations 0001-0004 with official CIS Linux, Windows, and PostgreSQL baselines and 26 multi-framework crosswalk mappings (CIS v8, NIST SP 800-53, PCI-DSS, ISO-27001).
  - Enforced strict immutability on published policy versions.
  - Implemented `/api/v1/compliance/matrix` calculating real-time framework compliance percentages.
  - Implemented standard `/health/live`, `/health/ready`, `/metrics`, and non-root Dockerfile.
  - Integrated `policyProxyRoutes.js` and dependency checks into `api-gateway`.
  - Expanded test suite: 31/31 unit & integration tests passing cleanly across 5 test suites.
- **Status:** Complete & Qualified.

### [2026-10-01] Action: Master Execution Plan & Architectural Roadmap Formulation
- **Actor:** Principal Backend Systems Architect Agent
- **Description:** Conducted exhaustive inspection and synthesis across all project specifications (`docs/rule.md`, `docs/agent.md`, `docs/microservices.md`, `docs/srs.md`, `docs/brd.md`, `docs/frontend.md`). Formulated and authored a comprehensive, step-by-step master execution roadmap across the remaining 6 delivery phases, embedding all 10 Golden Rules, zero-tolerance pre-commit gates, mathematical formulations, and Definition of Done criteria. Saved artifact to `master_execution_plan.md`.
- **Status:** Complete. Ready for Phase 2 implementation.

### [2026-09-30] Action: Phase 1 Microservices Vertical Slice Implementation (`asset-service` + `api-gateway`)
- **Actor:** Backend Systems Architect Agent
- **Description:** Implemented the foundational microservices monorepo and first vertical slice:
  - Created root workspace and shared packages (`@aegis/contracts`, `@aegis/logger`).
  - Implemented `asset-service` with PostgreSQL schema migrations (`asset_db`), strict Vault URI enforcement, and non-root Dockerfile.
  - Implemented `api-gateway` as the reverse proxy router with correlation tracking and RFC 7807 problem details.
  - Configured `docker-compose.yml` for local deployment.
  - Built comprehensive unit & integration tests (19/19 tests passing).
- **Status:** Complete & Qualified.

### [2026-09-30] Action: Legacy Backend Directory Flush
- **Actor:** Backend Systems Architect Agent
- **Description:** Per user instruction, completely wiped the legacy monolithic backend directory (`backend/`). Removed all legacy apps, ad-hoc workers, and monolithic migrations to ensure an uncontaminated environment for the clean microservices build. Historical code remains safely accessible in Git history.
- **Status:** Complete. `backend/` directory is empty and ready for microservices scaffolding.

### [2026-09-30] Action: Comprehensive Microservices Documentation Restructuring & Redundancy Purge
- **Actor:** Backend Systems Architect Agent
- **Description:** Restructured and authored the authoritative documentation baseline for AEGIS SCM backend transformation based on `SCM_MICROSERVICES_TESTABLE_MIGRATABLE_GUIDE.md`. Purged redundant legacy comparison files, consolidated frontend documentation into `docs/frontend.md`, and enriched `srs.md`, `brd.md`, and `microservices.md` with complete API schemas, mathematical formulations, and data dictionaries.
- **Core Baseline Files Maintained:**
  - `docs/project.md`
  - `docs/brd.md`
  - `docs/srs.md`
  - `docs/microservices.md`
  - `docs/frontend.md`
  - `docs/agent.md`
  - `docs/decision.md`
  - `docs/rule.md`
- **Impact:** Established strict boundaries for microservices decomposition, database-per-service isolation, and eliminated ~15 MB of redundant/repetitive legacy artifacts.

---

## 3. Architecture Decision Records (ADRs)

### ADR-006: Local Host Port Collision Avoidance
- **Status:** Accepted (Historical)
- **Context:** Standard local development ports (5432 for Postgres, 8080 for web proxy) frequently collide with existing developer workstations or container services.
- **Decision:** Bind AEGIS PostgreSQL container to host port `5433` (`postgres://scm:scm@localhost:5433/scm`) and AEGIS API Server to host port `8081` (`http://localhost:8081`). Frontend runs on port `3000`.
- **Consequences:** Guarantees conflict-free local startup across diverse developer workstations without interfering with default local services.

### ADR-007: Test Suite Stabilization Baseline
- **Status:** Accepted (Historical)
- **Context:** Rigid regex assumptions and unique constraint collisions in test fixtures caused intermittent test failures in the inherited codebase.
- **Decision:** Standardize UUID validation regex in `validation.js` to `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i` and introduce idempotent database cleanups in test hooks (`tests/integration/api.test.js`).
- **Consequences:** Achieved 100% test passing baseline (58/58 tests passing) and clean foundation validation (`npm run validate` 0 errors).

### ADR-001: Strict Database-per-Service Isolation
- **Status:** Accepted
- **Context:** The existing backend uses a single monolithic PostgreSQL database (`scm`) accessed by both `api-server` and background workers.
- **Decision:** Every microservice (`asset-service`, `policy-service`, `assessment-service`, `finding-service`, `audit-service`) must own a separate logical PostgreSQL database. Cross-database queries or shared SQL joins are strictly forbidden.
- **Consequences:** Eliminates schema coupling and facilitates independent zero-downtime scaling; requires asynchronous events or REST calls for cross-domain data aggregation.

### ADR-002: Message-Driven Asynchronous Assessment Scheduling
- **Status:** Accepted
- **Context:** Running vulnerability and configuration baseline audits can take minutes to hours across large server fleets. Direct synchronous HTTP requests cause gateway timeouts and connection exhaustion.
- **Decision:** Use an asynchronous Message Broker (RabbitMQ / NATS) for scan dispatch. `assessment-service` publishes scan intent; `job-orchestrator` leases jobs; `collector` executes in background and reports back structured evidence.
- **Consequences:** Decouples control plane APIs from scan runtimes; provides built-in retries, backpressure, and dead-letter handling.

### ADR-003: Outbound-Only Execution Plane (Collector Topology)
- **Status:** Accepted
- **Context:** Traditional centralized scanners require inbound firewall exceptions and high-privilege credentials into customer network segments.
- **Decision:** Collectors are deployed inside target network segments and establish outbound mTLS connections to the central orchestrator. Collectors poll or receive leased tasks and execute locally over SSH/WinRM.
- **Consequences:** Eliminates customer firewall penetration; enhances security posture and simplifies enterprise adoption.

### ADR-004: Expand / Migrate / Contract Schema Lifecycle
- **Status:** Accepted
- **Context:** Database schema updates in distributed microservices can cause downtime if old service versions encounter unexpected column changes.
- **Decision:** All database migrations must follow the three-phase Expand $\to$ Migrate $\to$ Contract pattern. Breaking schema changes in a single migration step are prohibited.
- **Consequences:** Ensures zero-downtime rolling updates and rollback safety across container deployments.

### ADR-005: Strangler Fig Pattern for Monolith Decomposition
- **Status:** Accepted
- **Context:** The system has an operational monolithic `api-server` (`app.js`, `store.js`) with passing tests that must not be disrupted abruptly.
- **Decision:** Incrementally extract domains behind the `api-gateway`. Start with `asset-service`, reroute `/api/v1/assets` to the new microservice while proxying legacy routes to `api-server`, until the monolith is fully decommissioned.
- **Consequences:** Mitigates migration risk; allows continuous verification of system integrity at each phase.

---

## 4. Handoff Protocol Checklist for Subsequent Agents
When resuming work or starting a new implementation task:
- [ ] Review the **Active Handoff State** above to verify the current phase and next task.
- [ ] Ensure any newly implemented service satisfies the **Definition of Done** in [microservices.md](microservices.md).
- [ ] Run all unit and integration test suites before marking a task complete.
- [ ] Update Section 1 (**Active Handoff State**) and append an entry to Section 2 (**Chronological Decision & Action Log**) with your changes.
