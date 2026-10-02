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

### Rule 10: Mandatory Decision Logging & Active Handoff Updates
Whenever an agent finishes a task, makes an architectural choice, or encounters an obstacle:
- Update [`docs/decision.md`](decision.md) immediately.
- Clearly document the active state, completed work, and next steps for the subsequent agent.

---

## 2. Step-by-Step Agent Execution Workflow

When an agent receives an implementation prompt, it must execute through the following procedural gates:

```text
[Step 1: Discover & Verify]
   │  - Read docs/decision.md to understand active phase.
   │  - Inspect target files and relevant existing tests.
   ▼
[Step 2: Define Contract]
   │  - Specify REST endpoint or Event payload in docs/srs.md.
   │  - Confirm no cross-service data leakage occurs.
   ▼
[Step 3: Implement & Containerize]
   │  - Implement service logic with robust error handling (RFC 7807).
   │  - Write database migrations (up + down) if stateful.
   │  - Create non-root Dockerfile.
   ▼
[Step 4: Verify & Qualify]
   │  - Execute unit tests and component tests.
   │  - Verify /health/live and /health/ready return 200 OK.
   │  - Verify clean startup via Docker Compose.
   ▼
[Step 5: Document & Handoff]
   │  - Record decisions and actions in docs/decision.md.
   │  - Hand off clean state with no uncommitted scratch artifacts.
   ▼
[COMPLETE]
```

---

## 3. Immediate Failure Conditions (Pre-Commit Gate)

An agent's task is considered **FAILED** if:
1. Direct cross-database queries or shared database tables are introduced.
2. Direct SSH/WinRM connections are initiated from the web or API server.
3. Plaintext secrets or credentials are hardcoded or written to persistent tables.
4. Container images run as root.
5. Unit or integration tests fail or are omitted.
6. The service does not implement `/health/live` and `/health/ready`.
7. [`docs/decision.md`](decision.md) is left unmodified after completing substantive work.
