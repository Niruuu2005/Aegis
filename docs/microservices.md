# SCM Microservices Architecture & Migration Blueprint

> **Reference Specification:** Synthesized from `SCM_MICROSERVICES_TESTABLE_MIGRATABLE_GUIDE.md`  
> **Status:** Authoritative Architectural Guide  
> **Target Scope:** Backend Microservices Decomposition, Execution Plane, and Containerization  

---

## 1. The Core Architectural Rule

**Use the exact same source code and container images in every environment.**

```text
Source Code
   │
   ▼
CI Pipeline
   │
   ▼
Versioned Container Images (e.g. aegis/asset-service:1.2.0)
   │
   ├──▶ Local Docker Compose (Developer workstation)
   ├──▶ Test / Integration Suite
   ├──▶ Staging Cluster
   └──▶ Production Kubernetes Cluster
```

Only configuration, credentials, network topologies, and replica counts vary between environments. Under no circumstances should developers maintain separate "local mock code" and "production code".

---

## 2. Target Microservices Topology

![SCM Microservices Architecture Topology](diagrams/scm-microservices-topology.jpg)

```text
                                  USERS / BROWSER
                                         │
                                       HTTPS
                                         │
                             +-----------------------+
                             |     Reverse Proxy     |
                             |      / NGINX Ingress  |
                             +-----------+-----------+
                                         │
                    +--------------------+--------------------+
                    │                                         │
                    ▼                                         ▼
            +---------------+                         +---------------+
            | SCM Frontend  |                         | Keycloak / IdP|
            | Web UI (Vite) |                         | OIDC / OAuth2 |
            +-------+-------+                         +---------------+
                    │
                    ▼
            +----------------+
            |  API Gateway   |
            |  (BFF Router)  |
            +-------+--------+
                    │  Internal REST / gRPC
         +----------+----------+-------------------+------------------+
         │                     │                   │                  │
         ▼                     ▼                   ▼                  ▼
    +------------+      +-------------+     +-------------+    +-------------+
    | Asset      |      | Policy      |     | Assessment  |    | Finding     |
    | Service    |      | Service     |     | Service     |    | Service     |
    +-----+------+      +------+------+     +------+------+    +------+------+
          │                    │                   │                  │
          ▼                    ▼                   ▼                  ▼
      PostgreSQL           PostgreSQL          PostgreSQL         PostgreSQL
      (asset_db)           (policy_db)       (assessment_db)     (finding_db)

                                                   │
                                                   ▼
                                          +------------------+
                                          |  Message Broker  |
                                          |  (RabbitMQ/NATS) |
                                          +--------+---------+
                                                   │
                                                   ▼
                                          +------------------+
                                          | Job Orchestrator |
                                          +--------+---------+
                                                   │
                                             mTLS / HTTPS
                                                   │
                                                   ▼
                                        +----------------------+
                                        |   Secure Collector   |
                                        |   (Execution Plane)  |
                                        +----+--------+--------+
                                             │        │
                                            SSH     WinRM
                                             │        │
                                             ▼        ▼
                                           Linux    Windows
```

---

## 3. Microservice Specifications & Boundaries

### 3.1 `api-gateway`
- **Role:** Edge routing, token verification, RBAC authorization, rate limiting, and correlation ID injection.
- **Port:** `8080` (public ingress mapped to `8081` or reverse proxy).
- **Dependencies:** Keycloak/JWT secret; downstream internal service URLs.
- **Data Store:** None (strictly stateless).

### 3.2 `asset-service`
- **Role:** Single source of truth for all enterprise infrastructure targets, metadata tags, network zones, and secret references (`vault://...`).
- **Data Store:** `asset_db` (PostgreSQL).
- **Endpoints:**
  - `GET /api/v1/assets`
  - `POST /api/v1/assets`
  - `GET /api/v1/assets/:id`
  - `PUT /api/v1/assets/:id`
  - `DELETE /api/v1/assets/:id`

### 3.3 `policy-service`
- **Role:** Authoritative library of CIS benchmarks, organization baselines, technical controls, severity levels, and multi-framework mappings (NIST, PCI-DSS, ISO).
- **Data Store:** `policy_db` (PostgreSQL).
- **Key Behavior:** Published policies and controls are strictly immutable. Updates generate a new version identifier.

### 3.4 `assessment-service`
- **Role:** Orchestrates security evaluations. Resolves asset groups and policy controls into granular scan jobs. Publishes jobs to the message broker.
- **Data Store:** `assessment_db` (PostgreSQL).
- **Decoupling Rule:** Never directly accesses target infrastructure or SSH. Dispatches jobs solely via the broker.

### 3.5 `job-orchestrator`
- **Role:** Asynchronous job broker consumer. Manages collector leasing, worker heartbeats, retries with exponential backoff, and dead-letter routing (DLQ).
- **Communication:** AMQP consumer / gRPC dispatcher.

### 3.6 `collector` (The Execution Plane)
- **Role:** Dispatched worker positioned in network zones close to target assets. Executes read-only commands and returns structured evidence.
- **Security Posture:** Outbound-only mTLS connection to control plane. Rejects inbound Internet connections.
- **Supported Targets:** Linux (SSH), Windows (WinRM), Databases (SQL read-only client), Cloud APIs (HTTPS).

### 3.7 `finding-service`
- **Role:** Evaluates collector evidence against policy criteria. Emits `PASS`, `FAIL`, `ERROR`. Tracks configuration drift velocity and maintains the finding lifecycle.
- **Data Store:** `finding_db` (PostgreSQL).

### 3.8 `audit-service`
- **Role:** Append-only cryptographic ledger of all administrative events, authentication actions, policy adjustments, and scan executions.
- **Data Store:** `audit_db` (PostgreSQL).

### 3.9 `remediation-service`
- **Role:** Closed-loop automated remediation engine orchestrating security fix lifecycles. Compiles idempotent playbooks (Ansible, Bash, PowerShell), requires explicit two-person approvals for Tier 0/1 assets, captures pre-flight target state snapshots with automatic inverse rollback scripts, dispatches jobs over RabbitMQ (`scm.remediation.jobs`), and triggers post-remediation verification assessments.
- **Port:** `3008` (internal; exposed via Gateway at `/api/v1/remediations`).
- **Data Store:** `remediation_db` (PostgreSQL on port `5433`).
- **Dependencies:** API Gateway, RabbitMQ Broker (`scm.remediation.*`), HashiCorp Vault (`@aegis/vault-client` on port `8200`).

---

## 4. Service Ownership & Data Isolation Rule

**Every microservice owns its data store exclusively.**

```text
[ ANTI-PATTERN: DO NOT IMPLEMENT ]
Asset Svc ──┐
Policy Svc ─┼──▶ [ Single Shared Database: scm ]
Scan Svc  ──┘

[ APPROVED PATTERN: MICROSERVICE DATA ISOLATION ]
Asset Svc       ──▶ asset_db
Policy Svc      ──▶ policy_db
Assessment Svc  ──▶ assessment_db
Finding Svc     ──▶ finding_db
Audit Svc       ──▶ audit_db
Remediation Svc ──▶ remediation_db
```

- Services must never execute direct cross-database SQL queries or cross-service schema joins.
- Data exchange happens exclusively through REST APIs, gRPC calls, or domain events.

---

## 5. Execution Plane Architecture & Collector Security

To avoid opening enterprise firewalls for inbound scanner connections, collectors reside inside the target network zone and initiate outbound connections:

```text
Customer Network Zone A
┌──────────────────────────────────────────────┐
│  Target Linux VMs       Target Windows Nodes │
│       ▲                         ▲            │
│       │ SSH                     │ WinRM      │
│  ┌────┴─────────────────────────┴────┐       │
│  │         Collector Instance        │       │
│  └──────────────────┬────────────────┘       │
└─────────────────────┼────────────────────────┘
                      │ Outbound mTLS Only
                      ▼
┌──────────────────────────────────────────────┐
│             AEGIS Control Plane              │
│       (Job Orchestrator / RabbitMQ)          │
└──────────────────────────────────────────────┘
```

### Safety Principles:
1. **Zero Plaintext Secrets:** Target credentials reside in Vault. Collectors receive short-lived tokens or fetch credentials ephemerally during job execution.
2. **Read-Only Inspection:** Baseline checks execute non-mutating inspection commands (e.g., `cat /etc/ssh/sshd_config`, `Get-ItemProperty`).
3. **Structured Evidence Contract:** Evidence returned by collectors must match a strict JSON schema:
   ```json
   {
     "jobId": "job-84920",
     "controlId": "CIS-SSH-001",
     "targetId": "asset-7c91",
     "collectedAt": "2026-09-30T12:05:00Z",
     "status": "SUCCESS",
     "output": "PermitRootLogin no\n",
     "exitCode": 0,
     "sha256": "4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a"
   }
   ```

### 5.1 Collector Transport Adapters & Remediation Engines
- **SSH Transport (Linux/Unix):** Non-root unprivileged service account execution; key-based or Vault JIT SSH authentication; command timeouts and output sanitization.
- **WinRM Transport (Windows Server):** HTTPS WinRM over port 5986; NLA credential negotiation; PowerShell cmdlet execution (`Get-ItemProperty`).
- **Fixture Adapter:** Offline deterministic stub for CI/CD test pipelines and air-gapped integration runs without external network dependencies.
- **Tri-Format Push Remediation Dispatcher:**
  - *Ansible Playbooks (`.yml`)*: Native tasks (`ansible.builtin.lineinfile`, `systemd`) with dry-run check-mode (`--check`).
  - *POSIX Bash Scripts (`.sh`)*: Hardened scripts with `set -euo pipefail` error traps.
  - *PowerShell Scripts (`.ps1`)*: Strict typed Windows cmdlets with rollback logic.

---

## 6. Database Migration Strategy: Expand / Migrate / Contract

To guarantee zero-downtime deployments without backward incompatibility:

1. **Expand:** Deploy migration adding new nullable columns or tables. Existing microservices continue running without disruption.
2. **Migrate:** Deploy new microservice versions that write to both old and new columns, and backfill data.
3. **Contract:** Once all clients run the new service version, deploy a cleanup migration dropping legacy columns.

All migrations must have verified forward and rollback scripts.

### 6.1 Monolithic Migration Mapping (0001–0013) to Isolated Databases
The existing 13 monolithic migrations are partitioned across dedicated microservice databases:

| Legacy Migration | Primary Tables / Seed Data | Target Microservice Database |
| :--- | :--- | :--- |
| `0001_initial_schema.sql` | Base schema, extensions (`uuid-ossp`) | Partitioned across all databases |
| `0002_add_auth_rbac.sql` | `users`, `roles`, `user_roles` | `api-gateway` / Keycloak |
| `0003_audit_events.sql` | `audit_events` | `audit_db` |
| `0004_asset_inventory.sql` | `assets` | `asset_db` |
| `0005_asset_groups.sql` | `asset_groups`, `asset_group_memberships` | `asset_db` |
| `0006_policy_manager.sql` | `policies`, `policy_versions`, `controls` | `policy_db` |
| `0007_framework_mappings.sql` | `framework_mappings` | `policy_db` |
| `0008_scan_jobs.sql` | `scan_jobs` | `assessment_db` |
| `0009_scan_results.sql` | `scan_results` | `assessment_db` |
| `0010_evidence.sql` | `evidence` | `assessment_db` |
| `0011_findings.sql` | `findings`, `baseline_snapshots` | `finding_db` |
| `0012_exceptions.sql` | `exception_requests`, `exception_approvals` | `finding_db` |
| `0013_arcon_benchmark_libraries.sql` | CIS Linux, Windows, PostgreSQL baselines + 26 crosswalks | `policy_db` |

---

## 7. Local Testing & Verification Infrastructure

Developers and automated CI pipelines run the entire platform locally via Docker Compose.

### Local Services Profile:
- **Core Compose (`docker-compose.yml`):**
  - `gateway`, `asset-service`, `policy-service`, `assessment-service`, `finding-service`
  - `postgres` (with separate service databases initialized)
  - `rabbitmq` (message bus)
- **Local Test Target (`lab-linux`):**
  - Disposable Alpine/Ubuntu OpenSSH container simulating target servers.
  - Allows full end-to-end verification without testing against live production servers.

### 7.1 Operational Test & Foundation Verification Baseline
All decomposed microservices must maintain green verification against the established test baseline:
```bash
# In backend/scm-platform:
npm run validate   # Executes foundation linting, schema validation, and health checks (0 errors)
npm test           # Executes all 58 unit & integration tests (58 pass, 0 fail)
```

---

## 8. Monolith-to-Microservices Migration Roadmap (Strangler Fig)

The existing monolithic Node.js backend (`apps/api-server`) is systematically extracted in phases:

```text
[Phase 1: Gateway & Asset Extraction]
  ├── Deploy api-gateway as front reverse proxy to api-server.
  ├── Carve out asset domain into apps/asset-service with dedicated asset_db.
  ├── Reroute /api/v1/assets from gateway directly to asset-service.
  └── Verify parity with frontend.

[Phase 2: Policy Service Extraction]
  ├── Carve out policy & CIS baseline domain into apps/policy-service.
  ├── Migrate baseline definitions into policy_db.
  └── Reroute /api/v1/policies to policy-service.

[Phase 3: Messaging & Assessment Engine]
  ├── Introduce RabbitMQ broker into local and staging deployments.
  ├── Decompose scan-worker into assessment-service and job-orchestrator.
  └── Transition scan dispatches to durable message queues.

[Phase 4: Collector & Execution Plane]
  ├── Package collector as an independent, lightweight container.
  ├── Implement SSH execution adapter against local test targets.
  └── Enforce structured evidence validation.

[Phase 5: Finding & Drift Service]
  ├── Extract evaluation engine into finding-service with finding_db.
  ├── Implement drift velocity calculation.
  └── Retire legacy monolithic api-server routes.
```

---

## 9. Definition of Done (DoD)

### For Every Service:
- [ ] Dedicated `Dockerfile` with multi-stage build running as non-root (`USER 10001:10001`).
- [ ] Explicit environment configuration via `.env` (no hardcoded settings).
- [ ] Health endpoints implemented: `/health/live` and `/health/ready`.
- [ ] Structured JSON logging with `correlationId` tracking.
- [ ] Prometheus metrics exposed at `/metrics`.
- [ ] Isolated database with automated migrations (up and down).
- [ ] Comprehensive unit tests and integration tests passing.
- [ ] Graceful termination handling (`SIGTERM` within 30s).

### For the Platform:
- [ ] Complete flow executes locally: Create Asset $\to$ Select Policy $\to$ Trigger Scan $\to$ Collector Executes $\to$ Finding & Drift Recorded.
- [ ] Zero shared database tables across services.
- [ ] All inter-service APIs versioned under `/api/v1/`.
