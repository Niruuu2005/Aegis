# Product Backlog

## 1. Backlog format

Each backlog item should be tracked with:

| Field | Meaning |
|---|---|
| ID | Stable story or epic ID |
| Priority | P0, P1, P2, P3 |
| Sprint target | Initial roadmap sprint |
| Requirement refs | Source requirement IDs |
| Story | User/business outcome |
| Acceptance criteria | Testable completion criteria |
| Migration notes | Data/API/integration/rollback notes |

## 2. MVP epics

| Epic | Priority | Sprint range | Scope |
|---|---|---|---|
| EPIC-FOUNDATION | P0 | 5-8 | Repo, CI/CD, auth, RBAC, audit, base environment |
| EPIC-ASSET | P0 | 8-9 | Asset CRUD, ownership, tags, groups |
| EPIC-POLICY | P0 | 10-12 | Policy CRUD, versions, controls, publishing |
| EPIC-SCAN | P0 | 13-17 | Scan orchestration, workers, credentials, evidence |
| EPIC-RISK | P0 | 18-20 | Risk scoring, finding generation, assignment, SLA |
| EPIC-EXCEPTION | P0 | 21-23 | Exception request, approval, expiry |
| EPIC-DASHBOARD | P0 | 24-26 | Dashboard, audit report, compliance exports |
| EPIC-IAM-AUDIT | P0 | 6-8 | RBAC, immutable audit events, permission checks |
| EPIC-NOTIFY | P0 | 27 | Owner notifications and critical system alerts |

## 3. Production epics

| Epic | Priority | Sprint range | Scope |
|---|---|---|---|
| EPIC-IMPORT | P1 | 8, 29 | Bulk import and CMDB sync |
| EPIC-FRAMEWORK | P1 | 11-12 | CIS, ISO, PCI, NIST, SOX, HIPAA mappings |
| EPIC-REMEDIATION | P1 | 20, 28 | Remediation guidance, ticketing integration |
| EPIC-REPORTING | P1 | 25-27 | Trend, executive, scheduled, exception reports |
| EPIC-ENTERPRISE-IAM | P1 | 32 | SSO, MFA, session policies |
| EPIC-VAULT | P1 | 30 | Vault/PAM credential retrieval |
| EPIC-SIEM | P1 | 31 | High-risk events and audit events to SIEM |
| EPIC-SCALE | P2 | 33-35 | Performance, scanner scale-out, evidence retention |
| EPIC-HARDENING | P1/P2 | 36-40 | Security, backup, DR, UAT, pilot, rollout |

## 4. MVP story backlog

### STORY-001: Initialize project structure

- Priority: P0
- Sprint target: 5
- Requirement refs: Dev Guide sections 2, 13
- Story: As an engineering team, we need a standard repository structure so services, workers, packages, tests, and deployment assets can evolve independently.
- Acceptance criteria:
  - Repository contains `apps`, `packages`, `plugins`, `tests`, `deployments`, `docs`, and `scripts`.
  - Local environment template exists.
  - CI/CD stages are defined.
- Migration notes:
  - Keep module boundaries implementation-neutral until stack is finalized.

### STORY-002: Create database baseline

- Priority: P0
- Sprint target: 4-5
- Requirement refs: Data Model, Dev Guide section 9
- Story: As a platform engineer, I need an initial normalized schema so core SCM workflows can persist audit-ready data.
- Acceptance criteria:
  - Schema includes users, roles, permissions, assets, policies, controls, scans, findings, exceptions, reports, audit events.
  - Indexes support documented filters.
  - Migrations are reviewable and rollback-aware.
- Migration notes:
  - Backfills must be idempotent.
  - Historical scan evidence must not be rewritten casually.

### STORY-003: Define OpenAPI contract

- Priority: P0
- Sprint target: 4-5
- Requirement refs: API Design
- Story: As an API consumer, I need versioned REST contracts so UI, integrations, and services can build against stable endpoints.
- Acceptance criteria:
  - `/api/v1` endpoints exist for assets, policies, scans, findings, exceptions, reports, audit, and health.
  - Standard success/error envelopes are documented.
  - Pagination and filtering are represented.
- Migration notes:
  - Breaking changes require a new API version or compatibility window.

### STORY-004: Implement RBAC foundation

- Priority: P0
- Sprint target: 6
- Requirement refs: FR-IAM-001, Security sections 2-4
- Story: As a platform administrator, I need role-based permissions so each module is protected.
- Acceptance criteria:
  - Default roles and permissions exist.
  - Every protected endpoint checks permission.
  - Object-level authorization is designed for assets, findings, reports, and evidence.
- Migration notes:
  - Seed roles and permissions must be idempotent.

### STORY-005: Implement immutable audit logging

- Priority: P0
- Sprint target: 7
- Requirement refs: FR-AUD-001
- Story: As an auditor, I need all security-relevant changes recorded immutably so actions can be traced.
- Acceptance criteria:
  - State-changing actions create audit events.
  - Audit events include actor, object, action, request context, and safe before/after values.
  - Audit records are append-only through normal application flows.
- Migration notes:
  - Audit table schema must support long retention and export.

### STORY-006: Asset CRUD and ownership

- Priority: P0
- Sprint target: 8
- Requirement refs: FR-AST-001, FR-AST-005
- Story: As a security administrator, I need to create and maintain assets with owners so findings can be assigned correctly.
- Acceptance criteria:
  - Required fields are validated.
  - Production assets require primary and fallback owner.
  - Assets can be soft-decommissioned.
  - Audit events are created for writes.
- Migration notes:
  - Decommissioned assets retain historical scan evidence.

### STORY-007: Asset grouping

- Priority: P0
- Sprint target: 9
- Requirement refs: FR-AST-003
- Story: As a security administrator, I need static and dynamic groups so policies and scans can target the right assets.
- Acceptance criteria:
  - Static groups support explicit membership.
  - Dynamic groups support technology, environment, criticality, and tags.
  - Group membership can be previewed before scan.
- Migration notes:
  - Dynamic group rules must be stored as versionable JSON.

### STORY-008: Policy drafts and versions

- Priority: P0
- Sprint target: 10-12
- Requirement refs: FR-POL-001, FR-POL-002
- Story: As a policy manager, I need policy drafts and immutable published versions so scans remain historically accurate.
- Acceptance criteria:
  - Draft versions can be edited.
  - Published versions cannot be modified.
  - Scan results reference the exact policy version.
  - Version history and change summary are visible.
- Migration notes:
  - Published policy immutability is a hard constraint.

### STORY-009: Control library

- Priority: P0
- Sprint target: 11
- Requirement refs: FR-POL-003, FR-POL-005
- Story: As a policy manager, I need reusable controls with severity and expected values so policies can be built consistently.
- Acceptance criteria:
  - Controls include code, title, description, severity, expected value, check logic, remediation, rollback, references.
  - Disabled controls are excluded from scans.
- Migration notes:
  - Control code uniqueness should be enforced within a policy version.

### STORY-010: Scan orchestration MVP

- Priority: P0
- Sprint target: 13-14
- Requirement refs: FR-SCN-001, FR-SCN-004
- Story: As a security administrator, I need to start and track scan batches so assessment work is visible.
- Acceptance criteria:
  - Manual scan creates a scan batch and jobs.
  - Job statuses move through queued, running, completed, failed, timeout.
  - One failed job does not fail the whole batch.
- Migration notes:
  - Job records must be idempotent for retries.

### STORY-011: Scanner credential references

- Priority: P0
- Sprint target: 13-14
- Requirement refs: FR-SCN-003
- Story: As a platform administrator, I need scanner credentials stored securely so secrets are never shown in plaintext.
- Acceptance criteria:
  - API returns only credential references, never secret values.
  - Worker resolves credentials just in time.
  - Logs mask credential material.
- Migration notes:
  - Use external vault/PAM in production; local encrypted references only for development.

### STORY-012: Evidence capture

- Priority: P0
- Sprint target: 15-17
- Requirement refs: FR-SCN-007
- Story: As an auditor, I need evidence for every completed control result so pass/fail decisions can be proven.
- Acceptance criteria:
  - Result stores collected value, expected value, method, timestamp, worker identity, and hash.
  - Sensitive values are masked or encrypted.
  - Evidence links to scan job, control, asset, and policy version.
- Migration notes:
  - Evidence retention policy must be explicit before production.

### STORY-013: Risk scoring

- Priority: P0
- Sprint target: 18
- Requirement refs: FR-RSK-002
- Story: As a security administrator, I need deterministic risk scores so findings can be prioritized.
- Acceptance criteria:
  - Score uses control severity and asset criticality.
  - Score explanation is stored or reproducible.
  - Unit tests cover all severity/criticality combinations.
- Migration notes:
  - Risk formula changes require versioning or recalculation policy.

### STORY-014: Finding generation and deduplication

- Priority: P0/P1
- Sprint target: 19
- Requirement refs: FR-RSK-001, FR-RSK-003, FR-RSK-004
- Story: As an asset owner, I need repeated failures tracked as one ongoing finding so remediation work is not duplicated.
- Acceptance criteria:
  - Failed controls create findings.
  - Repeated failures update repeat count and last detected date.
  - Passing revalidation can close findings.
- Migration notes:
  - Deduplication key should include asset, control, and policy version.

### STORY-015: Remediation workflow

- Priority: P0
- Sprint target: 20
- Requirement refs: FR-REM-001, FR-REM-002, FR-REM-003
- Story: As an asset owner, I need assigned findings with comments and validation so remediation can be tracked to closure.
- Acceptance criteria:
  - Findings can be assigned and moved through approved statuses.
  - Comments and fix evidence are stored.
  - Closure requires successful rescan or approved manual validation.
- Migration notes:
  - Status transitions should be auditable and finite-state controlled.

### STORY-016: Exception request and approval

- Priority: P0
- Sprint target: 21-22
- Requirement refs: FR-EXC-001, FR-EXC-002, FR-EXC-003
- Story: As an asset owner, I need to request temporary exceptions with business justification so unresolved risks can be formally governed.
- Acceptance criteria:
  - Required fields are enforced.
  - Authorized risk approvers can approve or reject.
  - Requester cannot approve own exception.
  - Exception status changes are audited.
- Migration notes:
  - Exception history must be retained for audit.

### STORY-017: Exception expiry

- Priority: P0
- Sprint target: 23
- Requirement refs: FR-EXC-004
- Story: As a risk approver, I need expired exceptions to reactivate findings so temporary risk acceptance does not become permanent.
- Acceptance criteria:
  - Scheduled job detects expired exceptions.
  - Finding is reopened or revalidation is triggered.
  - Owner is notified.
  - Audit event is written.
- Migration notes:
  - Expiry job must be idempotent.

### STORY-018: Dashboard MVP

- Priority: P0
- Sprint target: 24
- Requirement refs: FR-RPT-001
- Story: As security leadership, I need a dashboard with compliance posture so risk can be managed.
- Acceptance criteria:
  - Dashboard shows compliance score, risk count, top failing controls, scan coverage.
  - Filters support environment, technology, criticality, owner, policy.
  - Page meets performance target for standard filters.
- Migration notes:
  - Use aggregated tables or materialized views if raw queries are slow.

### STORY-019: Audit report export

- Priority: P0
- Sprint target: 25-26
- Requirement refs: FR-RPT-002
- Story: As an auditor, I need exportable reports so evidence can be reviewed outside the platform.
- Acceptance criteria:
  - Compliance report can be generated in PDF and CSV/XLSX where required.
  - Report includes filter snapshot and generated-by metadata.
  - Download authorization is enforced and audited.
- Migration notes:
  - Report files should be stored separately from transactional metadata.

### STORY-020: Notification service

- Priority: P0
- Sprint target: 27
- Requirement refs: FR-INT-004
- Story: As an asset owner, I need notifications for assignments, SLA breach, scan failure, and exception expiry so action is timely.
- Acceptance criteria:
  - Event-driven notifications are generated.
  - Delivery errors are visible and retried.
  - Templates avoid leaking secrets or sensitive evidence.
- Migration notes:
  - Notification history should support operational troubleshooting.

## 5. Production backlog highlights

| ID | Priority | Sprint target | Story |
|---|---|---|---|
| STORY-101 | P1 | 8, 29 | Import assets from CSV/XLSX/API and CMDB with row-level validation errors |
| STORY-102 | P1 | 11-12 | Map controls to CIS, ISO 27001, PCI DSS, NIST, SOX, HIPAA, and custom frameworks |
| STORY-103 | P1 | 15-16 | Add Linux, Windows, database, and network control families for MVP acceptance |
| STORY-104 | P1 | 20 | Calculate SLA due dates by severity and environment |
| STORY-105 | P1 | 28 | Create and synchronize tickets in Jira, ServiceNow, or equivalent |
| STORY-106 | P1 | 30 | Retrieve scanner credentials from vault/PAM |
| STORY-107 | P1 | 31 | Forward high-risk findings and audit events to SIEM |
| STORY-108 | P1 | 32 | Enable SAML/OIDC SSO and MFA for privileged roles |
| STORY-109 | P2 | 33-35 | Optimize dashboard, evidence storage, scanner scaling, and retention |
| STORY-110 | P1 | 37-40 | Validate backup, DR, UAT, production pilot, and operations handover |
