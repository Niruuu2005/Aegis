# AEGIS SCM — Agent Execution Flow Rules & Guardrails

> **Document Status:** Mandatory Execution Standard  
> **Target Audience:** All AI Coding Agents, Engineers, and Automation Pipelines  
> **Enforcement:** Strict (Violations fail CI and must be immediately rolled back)  

---

## 1. Golden Rules of System Architecture

### Rule 1: Repository Inspection First
Never modify code, configurations, or dependencies before thoroughly inspecting the active repository state. Determine:
- Existing package manager, scripts, and runtime versions.
- Port allocations across active services.
- Current database schemas and migration history.
- Existing environment variable conventions.

### Rule 2: Service & Data Isolation (Database-per-Service)
Every microservice owns its business capability and data store exclusively.
- **FORBIDDEN:** Direct SQL queries across service databases; shared database tables; cross-service foreign keys.
- **MANDATORY:** Inter-service communication must strictly use versioned REST APIs (`/api/v1/*`), gRPC, or domain events via the Message Broker.

### Rule 3: Single Container Image Across All Environments
Build once, deploy everywhere.
- **FORBIDDEN:** Maintaining separate "dev code" vs. "production code" or separate development container images.
- **MANDATORY:** The exact same image digest built in CI runs on local Docker Compose, staging, and production Kubernetes. Only environment variables (`.env` / ConfigMaps) and secret references vary.

### Rule 4: Execution Plane Isolation (Collector Boundary)
Web servers, API gateways, and control plane microservices must never connect directly to target infrastructure.
- **FORBIDDEN:** Direct SSH, WinRM, or database admin connections from control plane APIs to target assets.
- **MANDATORY:** All target inspections must be dispatched asynchronously through the Message Broker to isolated collectors operating in the target network zone.

### Rule 5: Zero Secrets in Code or Application Tables
Credentials must never be hardcoded, committed to git, or stored in plaintext in application databases.
- **FORBIDDEN:** Committing API keys, private keys, passwords, or storing plaintext passwords in `asset_db`.
- **MANDATORY:** All target credentials must be referenced via secure URIs (e.g., `vault://linux/prod/read-only`). Collectors resolve secrets ephemerally at runtime and erase them from memory upon task completion.

### Rule 6: Expand / Migrate / Contract Schema Evolutions
Database changes must never break running services.
- **FORBIDDEN:** Renaming or dropping columns currently in use by active microservice instances.
- **MANDATORY:** Every schema change must follow the 3-step lifecycle:
  1. *Expand:* Add new column/table as nullable.
  2. *Migrate:* Deploy service that dual-writes and backfills data.
  3. *Contract:* Drop deprecated column after all clients are updated.
  All migrations must have automated rollback (`down`) scripts verified.

### Rule 7: Non-Root Container Execution
Security configuration management systems must exemplify container hardening.
- **FORBIDDEN:** Running containers as root (`UID 0`).
- **MANDATORY:** Every Dockerfile must specify a non-root unprivileged runtime user (e.g. `USER 10001:10001`).

### Rule 8: Standard Observability & Health Endpoints
Every microservice must expose standard probes:
- `GET /health/live`: Returns `200 OK` if the process is alive.
- `GET /health/ready`: Returns `200 OK` only if database pools and broker connections are healthy.
- `GET /metrics`: Exposes Prometheus-compatible metric counters and histograms.
- All logs must be structured JSON and include the `correlationId` extracted from the `X-Correlation-ID` header.

### Rule 9: Graceful Shutdown
Every service must trap `SIGTERM` and `SIGINT` signals, stop accepting new connections, finish in-flight requests, flush log buffers, close database pools, and terminate within a 30-second window.

### Rule 10: Mandatory Session Handoff, Decision Logging & State Synchronization
Every agent operating on the AEGIS SCM repository must maintain zero context loss across sessions and turns. Whenever an agent finishes a task, makes an architectural decision, modifies code or documentation, or encounters an obstacle:
- **Mandatory Update to [`docs/decision.md`](decision.md):**
  1. **Update Section 1 (Active Handoff State):** Synchronize the current timestamp, active phase, overall status, completed components list, test qualification metrics, and explicit immediate next task.
  2. **Append to Section 2 (Chronological Decision & Action Log):** Add an entry recording the agent role/actor, timestamp, comprehensive technical description of changes, list of modified/created files, test results, and status.
  3. **Record Architectural Decisions (ADRs) in Section 3:** If any structural pattern, protocol, port, or schema change was decided, author a formal ADR (Status, Context, Decision, Consequences).
- **Mandatory Documentation Synchronization:** If contracts, APIs, CLI commands, security rules, or database models change, the agent must synchronously update the corresponding documentation ([`srs.md`](srs.md), [`brd.md`](brd.md), [`project.md`](project.md), [`microservices.md`](microservices.md), [`report.md`](report.md)).
- **Mandatory Chat Response Structure:** Every agent response concluding a task or turn must provide:
  1. **Summary of What Was Done:** A crisp breakdown of concrete code, architectural, or documentation modifications made in the session.
  2. **Current Handoff Baseline:** State of the repository, passing test counts, and current phase status.
  3. **What to Do Next & Architectural Brief:** The prioritized next task, why it is needed, and technical guidance on how to implement it.

### Rule 11: Mandatory CLI Tool Synchronization & Step-by-Step Diagnostic Observability
As microservices, API contracts, messaging topologies, and operational workflows evolve across development phases, the `@aegis/cli` tool ([`backend/apps/aegis-cli`](../backend/apps/aegis-cli)) must be continuously updated in tandem with backend services:
- **Complete Microservices Integration:** Every operational capability in the microservices platform must be exposed and executable via the CLI tool (e.g. `--health` / `health` topology monitor, `--mode scan` / `scan` inspection pipeline, root JIT privilege elevation).
- **Transparent Step-by-Step Tracing ("What, Where, and How"):** The CLI tool must provide transparent step-by-step diagnostic observability (`--trace`, `--verbose`, or `trace on`) showing the exact execution path across all microservices:
  1. **Step 1 (Policy Governance):** What policy/controls are evaluated, where (Gateway `:8081` -> Policy Service `:3002`), and how (HTTP GET with correlation IDs).
  2. **Step 2 (Assessment & Queue Dispatch):** What scan job is created, where (Gateway `:8081` -> Assessment Service `:3003`), and how (RabbitMQ `:5672` direct exchange `scm.direct` -> queue `scm.scan.jobs`).
  3. **Step 3 (Execution Plane & Evidence Collection):** What commands are executed on target hosts, where (Collector Service `:3005` via outbound SSH `:2222`), and how (zero-mutation assertion parsing with SHA-256 evidence hashing).
  4. **Step 4 (Drift & Risk Engine):** What configuration drifts and findings are calculated, where (Gateway `:8081` -> Finding Service `:3006`), and how (Risk formula $R(f) = C_{asset} \times S_{control} \times E_{exposure}$ and SLA calculation).
  5. **Step 5 (Cryptographic Audit Ledger):** What security events are attested, where (Gateway `:8081` -> Audit Service `:3007`), and how (SHA-256 Merkle chained ledger commit).
- **Debuggability First:** Engineers and operators must be able to diagnose platform latency, routing failures, or broker bottlenecks directly from the CLI without having to inspect raw Docker logs.

---

## 2. Step-by-Step Agent Execution Workflow

When an agent receives an implementation prompt, it must execute through the following procedural gates:

```text
[Step 1: Discover & Verify]
   │  - Read docs/decision.md to understand active phase and immediate handoff task.
   │  - Inspect target files, schemas, contracts, and relevant existing tests.
   ▼
[Step 2: Define Contract]
   │  - Specify REST endpoint or Event payload in docs/srs.md.
   │  - Confirm database-per-service isolation and no cross-service data leakage.
   ▼
[Step 3: Implement & Containerize]
   │  - Implement service logic with robust error handling (RFC 7807 problem details).
   │  - Write database migrations (up + down) if stateful (Expand/Migrate/Contract).
   │  - Create non-root Dockerfile and update docker-compose.yml if new service.
   ▼
[Step 4: CLI Integration & Diagnostic Tracing]
   │  - Update backend/apps/aegis-cli with commands, flags, and health probes.
   │  - Ensure step-by-step trace mode displays what, where, and how requests flow.
   ▼
[Step 5: Verify & Qualify]
   │  - Execute unit tests and component tests (e.g. npm test across all packages).
   │  - Verify /health/live and /health/ready return 200 OK across all services.
   │  - Verify clean startup via Docker Compose / Vite build.
   ▼
[Step 6: Document, Synchronize & Handoff]
   │  - Update docs/decision.md (Active Handoff State + Chronological Log + ADRs).
   │  - Synchronize affected domain docs (srs.md, project.md, microservices.md, report.md).
   │  - Formulate end-of-chat handoff: Work Done Summary, State Check, and Next Steps Brief.
   ▼
[COMPLETE]
```

---

## 3. Immediate Failure Conditions (Pre-Commit Gate)

An agent's task is considered **FAILED** and must be rolled back or corrected if:
1. Direct cross-database queries, shared database tables, or cross-service SQL joins are introduced.
2. Direct SSH/WinRM connections are initiated from the web or API server (bypassing collectors).
3. Plaintext secrets or credentials are hardcoded or written to persistent tables.
4. Container images run as root (`UID 0`).
5. Unit or integration tests fail or are omitted.
6. The service does not implement `/health/live` and `/health/ready`.
7. [`docs/decision.md`](decision.md) is left unmodified after completing substantive work.
8. The response omits the required session handoff summary, active state, or next steps brief.
9. Backend microservice features or workflows are introduced without synchronizing the `@aegis/cli` tool and step-by-step diagnostic observability.

