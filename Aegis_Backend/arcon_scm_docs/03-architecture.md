# 03 - Architecture

## 1. Architecture overview

SCM architecture should separate user interface, API services, policy engine, scanner workers, reporting, integration services, and storage.

```text
Users / Auditors / Admins
        |
        v
Web UI / API Clients
        |
        v
API Gateway / Backend Services
        |
        +--> Identity & RBAC Service
        +--> Asset Service
        +--> Policy Service
        +--> Scan Orchestrator
        +--> Risk & Finding Service
        +--> Workflow Service
        +--> Exception Service
        +--> Reporting Service
        +--> Integration Service
        |
        v
Message Queue / Job Queue
        |
        v
Scanner Workers / Connectors
        |
        v
Target Assets: OS, DB, Network, Middleware, Cloud

Storage Layer:
- Application DB
- Evidence Store
- Audit Log Store
- Report Store
- Secret Vault Integration
```

## 2. Logical components

### 2.1 Web UI

Responsible for:

- Dashboard
- Asset inventory
- Policy creation
- Scan management
- Findings workflow
- Exception approval
- Reports
- Admin settings

### 2.2 API Gateway

Responsible for:

- Authentication enforcement
- Rate limiting
- Request validation
- Routing to backend services
- API versioning

### 2.3 Asset Service

Responsible for:

- Asset CRUD
- Asset grouping
- CMDB import
- Tags and metadata
- Ownership mapping

### 2.4 Policy Service

Responsible for:

- Policy CRUD
- Control library
- Policy versioning
- Framework mappings
- Baseline assignment

### 2.5 Scan Orchestrator

Responsible for:

- Building scan jobs
- Queuing jobs
- Selecting scanner workers
- Tracking scan progress
- Handling retry and timeout
- Enforcing concurrency limits

### 2.6 Scanner Workers

Responsible for:

- Connecting to target assets
- Running control checks
- Collecting evidence
- Returning normalized results

Scanner workers should be stateless where possible.

### 2.7 Risk and Finding Service

Responsible for:

- Evaluating scan results
- Calculating compliance score
- Creating/updating findings
- Assigning severity and SLA
- Deduplicating repeat failures

### 2.8 Workflow Service

Responsible for:

- Assignment
- Status transitions
- Approval flows
- Notifications
- SLA tracking

### 2.9 Exception Service

Responsible for:

- Exception request
- Review and approval
- Expiry tracking
- Revalidation after expiry

### 2.10 Reporting Service

Responsible for:

- PDF/CSV/XLSX generation
- Audit reports
- Compliance reports
- Executive reports
- Scheduled report delivery

### 2.11 Integration Service

Responsible for:

- CMDB sync
- Ticketing sync
- SIEM forwarding
- Email/SMS/Teams/Slack notifications
- Vault/PAM integration

## 3. Data flow: scan execution

```text
1. User schedules scan
2. Scan orchestrator creates scan batch
3. Queue stores scan jobs
4. Scanner worker picks job
5. Worker fetches policy controls
6. Worker retrieves connection credential through vault/PAM
7. Worker connects to asset
8. Worker collects evidence
9. Worker returns normalized result
10. Risk service evaluates pass/fail
11. Finding service creates or updates findings
12. Dashboard/reporting indexes results
13. Notifications sent to owners
```

## 4. Data flow: exception lifecycle

```text
1. Owner requests exception for finding
2. System validates required justification
3. Risk approver receives notification
4. Approver accepts/rejects/request changes
5. Approved exception suppresses active SLA until expiry
6. System monitors expiry date
7. Expired exception reopens/revalidates finding
8. Audit log stores full history
```

## 5. Deployment options

### 5.1 Single-node deployment

Good for lab/demo.

Components on one VM:

- Web UI
- Backend API
- Database
- Scanner worker
- Report engine

Limitations:

- Not highly available
- Limited scale
- Suitable only for learning or small non-critical use

### 5.2 Distributed deployment

Good for production.

- Load-balanced UI/API nodes
- Separate DB cluster
- Multiple scanner worker nodes
- Dedicated queue
- Dedicated reporting worker
- Dedicated integration worker

### 5.3 Segmented network deployment

Used when assets sit in multiple network zones.

- Central management server
- Remote scanner nodes in each zone
- Strict outbound communication from scanner to central server
- No inbound access from central to restricted zones if avoidable

## 6. Network considerations

Scanner workers need controlled connectivity to target assets.

Examples:

| Asset type | Common ports/protocols |
|---|---|
| Linux | SSH 22 |
| Windows | WinRM 5985/5986, WMI/RPC depending implementation |
| Database | Oracle 1521, MSSQL 1433, PostgreSQL 5432, MySQL 3306 |
| Network devices | SSH 22, SNMP 161, HTTPS API |
| Cloud | HTTPS 443 to provider APIs |

Actual ports depend on implementation and organization standards.

## 7. Security architecture principles

- Least privilege for scanner accounts.
- No plaintext secrets in application logs.
- Encrypt all traffic with TLS.
- Store evidence tamper-resistantly.
- Restrict policy modification to authorized roles.
- Enforce MFA for privileged users.
- Keep scanner nodes hardened.
- Separate production and non-production deployments.
- Sign scanner plugins or verify checksums.
- Maintain strict audit trails.

## 8. High availability design

Recommended production setup:

- Two or more API nodes
- Two or more scanner workers per critical zone
- Highly available database
- Durable message queue
- Object storage or file store replication for reports/evidence
- Regular backup validation
- Health checks and auto-restart

## 9. Scalability design

Scale by:

- Adding scanner workers
- Partitioning scan jobs by asset group
- Using queue-based execution
- Storing evidence separately from transactional metadata
- Caching policy versions
- Archiving old scan results
- Indexing findings by asset, severity, status, and owner

## 10. Failure handling

| Failure | Expected behavior |
|---|---|
| Asset unreachable | Mark asset scan failed, keep batch running |
| Credential failure | Mark credential error and notify owner/admin |
| Worker crash | Job returns to queue or fails after timeout |
| Database unavailable | Stop writes, retry, alert operations |
| Report generation failure | Mark report failed, allow retry |
| Integration failure | Queue retry and show sync error |

## 11. Architecture decision records

Use ADR files for major decisions.

Example ADR topics:

- Agentless vs agent-based scanning
- Queue technology selection
- Evidence storage model
- Risk scoring formula
- Policy versioning strategy
- Multi-tenant design
- Secret vault integration
