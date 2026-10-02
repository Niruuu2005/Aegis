# AEGIS SCM — Project Overview & Backend Microservices Transformation

> **Document Status:** Active Engineering Plan  
> **Focus:** Backend Microservices Architecture & Decoupled Services  
> **Target Release:** AEGIS Microservices v2.0  

---

## 1. Project Vision & Mission

**AEGIS** is an enterprise-grade, open-source **Security Configuration Management (SCM)** platform. It continuously audits distributed infrastructure against security baselines (CIS Benchmarks, NIST SP 800-53, PCI-DSS, ISO/IEC 27001), calculates real-time configuration drift, and automates push-remediation.

### Current Objective: Backend Microservices Decomposition
The platform is transitioning its backend from a monolithic Node.js application (`api-server`) to a **resilient, independently testable, and cloud-migratable Microservices Architecture**. 

While the React frontend is operational, all immediate engineering velocity is dedicated to decomposing and building the decoupled backend services, robust API contracts, asynchronous execution plane, and database-per-service isolation.

---

## 2. Target Architecture Overview

The system divides into two core operational planes:
1. **Control Plane:** Microservices managing assets, policies, assessments, findings, and audit trails.
2. **Execution Plane:** Secure, isolated collectors operating close to managed targets (Linux, Windows, DBs, Cloud), communicating outbound-only with the control plane.

```text
                             [ USER / FRONTEND ]
                                      |
                                HTTPS / REST
                                      |
                           +--------------------+
                           |    API Gateway     |
                           |  (BFF & Auth Proxy)|
                           +---------+----------+
                                     |
    +-------------------+------------+------------+--------------------+
    |                   |                         |                    |
    v                   v                         v                    v
+------------+   +--------------+          +--------------+     +--------------+
|   Asset    |   |    Policy    |          |  Assessment  |     |   Finding    |
|  Service   |   |   Service    |          |   Service    |     |   Service    |
+-----+------+   +------+-------+          +------+-------+     +------+-------+
      |                 |                         |                    |
  PostgreSQL        PostgreSQL                    |                PostgreSQL
  (asset_db)        (policy_db)                   v                (finding_db)
                                          +---------------+
                                          | Message Broker|
                                          | RabbitMQ/NATS |
                                          +-------+-------+
                                                  |
                                                  v
                                          +---------------+
                                          |      Job      |
                                          |  Orchestrator |
                                          +-------+-------+
                                                  |
                                             mTLS / HTTPS
                                                  |
                                                  v
                                          +---------------+
                                          |   Collector   |
                                          | (SSH / WinRM) |
                                          +-------+-------+
                                                  |
                                          +-------+-------+
                                          | Target Assets |
                                          +---------------+
```

---

## 3. Microservice Domains (Backend Focus)

| Service | Primary Responsibility | Data Store | Communication |
| :--- | :--- | :--- | :--- |
| **`api-gateway`** | Single entry point, JWT authentication, RBAC authorization, rate limiting, request correlation IDs (`X-Correlation-ID`), request routing. | None (Stateless) | Inbound HTTP; Outbound HTTP/gRPC |
| **`asset-service`** | Inventory of targets (servers, network devices, DBs, cloud), zones, collector mappings, credential vault references. | `asset_db` (PostgreSQL) | REST API / Events |
| **`policy-service`** | Baseline definitions, CIS controls, framework mappings (NIST/PCI/ISO), severity, test assertions, versioning. | `policy_db` (PostgreSQL) | REST API / Events |
| **`assessment-service`** | Assessment scheduling, asset-to-policy resolution, job trigger, state lifecycle (`QUEUED` $\to$ `COMPLETED`). | `assessment_db` (PostgreSQL) | REST API / Message Broker |
| **`job-orchestrator`** | Job leasing, execution tracking, timeouts, retries, dead-lettering, collector dispatch. | Redis / State Broker | AMQP / NATS |
| **`collector`** | Execution-plane worker; authenticates to targets (SSH/WinRM/APIs), runs read-only checks, collects structured evidence. | Ephemeral / Output queue | Outbound mTLS |
| **`finding-service`** | Evaluates evidence vs expected baselines; manages finding lifecycle (`PASS`, `FAIL`, `DRIFT`, `FIXED`, `EXCEPTION`). | `finding_db` (PostgreSQL) | Event Consumer / REST |
| **`audit-service`** | Tamper-evident append-only ledger of all platform mutations, logins, policy changes, and remediation actions. | `audit_db` (PostgreSQL) | Event Consumer / REST |

---

## 4. Key Design Principles

1. **Same Container Images Everywhere:** The exact same Docker image built in CI runs on local Docker Compose, staging, and production Kubernetes. Only configuration (`.env` / ConfigMaps) changes.
2. **Database-per-Service:** No service ever reads or writes another service's database directly. Communication occurs exclusively via versioned REST APIs or asynchronous events.
3. **Execution Plane Isolation:** Web and API services never make direct SSH or WinRM connections to enterprise infrastructure. Only isolated collectors execute scans.
4. **Zero Secrets in Persistence:** Credentials are never stored as plaintext or static values in databases. Services reference secrets via Vault pointers (`vault://...`).
5. **Expand $\to$ Migrate $\to$ Contract:** All database schema changes are backward-compatible and split into separate phases to guarantee zero-downtime deployments.
6. **Every Service Independently Testable:** Each service contains unit tests, integration tests against isolated test databases, and its own local test compose profile.

---

## 5. Implementation Roadmap (Backend Build Order)

```text
[Phase 1: Control Baseline]
    ├── Dockerize Frontend & Deploy API Gateway (BFF)
    ├── Implement Asset Service (asset_db + CRUD + Vault Ref)
    └── Acceptance: End-to-end asset creation & retrieval through Gateway

[Phase 2: Policy & Compliance]
    ├── Implement Policy Service (policy_db + CIS Benchmarks + Controls)
    └── Acceptance: Query policies & controls through Gateway

[Phase 3: Messaging & Job Orchestration]
    ├── Deploy Message Broker (RabbitMQ / NATS)
    ├── Implement Assessment Service (assessment_db)
    ├── Implement Job Orchestrator (lease, timeout, dead-letter)
    └── Acceptance: Assessment triggers asynchronous scan jobs on broker

[Phase 4: Execution Plane (Collector)]
    ├── Implement Collector Service (Linux SSH adapter first)
    ├── Connect to local disposable Linux test target container
    └── Acceptance: Collector executes read-only inspection and produces structured evidence

[Phase 5: Findings, Drift & Verification]
    ├── Implement Finding Service (finding_db + evaluation engine)
    ├── Calculate configuration drift and emit compliance findings
    └── Acceptance: Full end-to-end flow (Asset + Policy + Scan + Evidence = Finding)
```

---

## 6. Repository Documentation Map

- **[BRD (Business Requirements Document)](brd.md):** Business drivers, stakeholder goals, compliance frameworks, and functional capabilities.
- **[SRS (Software Requirements Specification)](srs.md):** Formal system specifications, functional & non-functional requirements, data models, and API behaviors.
- **[Microservices Blueprint](microservices.md):** Detailed technical specifications, contracts, networking, deployment, and migration guide based on `SCM_MICROSERVICES_TESTABLE_MIGRATABLE_GUIDE.md`.
- **[Agent Execution Protocol](agent.md):** AI agent persona, architectural boundaries, operating guidelines, and task handoff structure.
- **[Decision Log & Handoffs](decision.md):** Living record of architectural decisions (ADRs), status updates, and session handoffs.
- **[Flow Rules](rule.md):** Mandatory execution rules, guardrails, and quality gates that agents must follow during implementation.
