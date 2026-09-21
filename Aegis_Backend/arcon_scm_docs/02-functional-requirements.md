# 02 - Functional Requirements

## 1. Requirement priority scale

| Priority | Meaning |
|---|---|
| P0 | Mandatory for MVP |
| P1 | Required for production rollout |
| P2 | Important for scale and maturity |
| P3 | Nice to have |

## 2. Asset Inventory

### FR-AST-001: Create asset

- Priority: P0
- The system shall allow authorized users to create assets manually.
- Required fields: hostname, IP/FQDN, technology type, environment, owner, criticality.
- Validation: IP/FQDN must be valid; owner must exist or be imported.

### FR-AST-002: Bulk import assets

- Priority: P1
- The system shall support asset import using CSV/XLSX/API.
- Failed rows must be reported with validation errors.

### FR-AST-003: Asset grouping

- Priority: P0
- The system shall support static and dynamic asset groups.
- Example dynamic group: all Linux production servers tagged `pci`.

### FR-AST-004: Asset lifecycle

- Priority: P1
- Asset statuses: active, inactive, decommissioned, suspended.
- Decommissioned assets must retain historical scan evidence.

### FR-AST-005: Asset ownership

- Priority: P0
- Every production asset must have a primary owner and fallback owner.

## 3. Policy and Baseline Management

### FR-POL-001: Create policy

- Priority: P0
- Users with policy admin permission shall create policies containing controls.

### FR-POL-002: Version policies

- Priority: P0
- Every policy change must create a version.
- Scan results must reference the exact policy version used.

### FR-POL-003: Control library

- Priority: P0
- The system shall maintain a reusable control library.

### FR-POL-004: Framework mapping

- Priority: P1
- Controls shall map to frameworks such as CIS, ISO 27001, PCI DSS, NIST, SOX, HIPAA, and custom internal standards.

### FR-POL-005: Control severity

- Priority: P0
- Each control shall have severity: critical, high, medium, low, informational.

### FR-POL-006: Remediation guidance

- Priority: P1
- Each control shall support remediation steps, validation command, rollback notes, and references.

## 4. Scan Management

### FR-SCN-001: Manual scan

- Priority: P0
- Authorized users shall manually run scans on one asset, asset group, or policy mapping.

### FR-SCN-002: Scheduled scan

- Priority: P0
- Users shall schedule daily, weekly, monthly, or custom cron-like scans.

### FR-SCN-003: Scan credentials

- Priority: P0
- Scanner credentials must be stored securely and never shown in plaintext.

### FR-SCN-004: Scan status

- Priority: P0
- Scan statuses: queued, running, completed, completed with errors, failed, cancelled.

### FR-SCN-005: Scan retry

- Priority: P1
- Failed scans may be retried based on configured retry count and delay.

### FR-SCN-006: Scan throttling

- Priority: P1
- The system shall limit concurrent scans to protect target assets.

### FR-SCN-007: Evidence capture

- Priority: P0
- Each control result must store evidence: collected value, expected value, collection method, timestamp, and scanner identity.

## 5. Finding and Risk Management

### FR-RSK-001: Generate finding

- Priority: P0
- Failed controls shall generate findings.

### FR-RSK-002: Risk scoring

- Priority: P0
- Risk score must consider control severity and asset criticality.

### FR-RSK-003: Finding deduplication

- Priority: P1
- Repeated failures for the same asset/control/policy version must update an existing finding instead of creating endless duplicates. Even databases deserve mercy.

### FR-RSK-004: Finding status

- Priority: P0
- Statuses: open, assigned, in progress, exception requested, exception approved, fixed pending validation, closed, reopened, false positive.

### FR-RSK-005: SLA calculation

- Priority: P1
- SLA due date shall be calculated based on severity and environment.

## 6. Remediation Workflow

### FR-REM-001: Assign owner

- Priority: P0
- Findings shall be assigned to asset owners or groups.

### FR-REM-002: Comments and evidence

- Priority: P0
- Users shall add comments, attachments, and fix evidence.

### FR-REM-003: Revalidation

- Priority: P0
- Closed findings require successful rescan or approved manual validation.

### FR-REM-004: Ticket integration

- Priority: P1
- The system shall create/update tickets in tools such as Jira, ServiceNow, or similar.

## 7. Exception Management

### FR-EXC-001: Request exception

- Priority: P0
- Users may request exception for one or more findings.

### FR-EXC-002: Exception fields

- Priority: P0
- Required fields: reason, business justification, compensating control, risk owner, expiry date.

### FR-EXC-003: Approval workflow

- Priority: P0
- Exception must be approved by authorized risk approver.

### FR-EXC-004: Expiry handling

- Priority: P0
- Expired exceptions shall automatically reopen or reactivate findings.

### FR-EXC-005: Exception report

- Priority: P1
- Report must show active, expired, expiring soon, rejected, and revoked exceptions.

## 8. Dashboard and Reporting

### FR-RPT-001: Compliance dashboard

- Priority: P0
- Show overall compliance score, risk count, top failing controls, and scan coverage.

### FR-RPT-002: Audit report

- Priority: P0
- Generate PDF/CSV/XLSX reports for audit evidence.

### FR-RPT-003: Trend report

- Priority: P1
- Show compliance trend over time.

### FR-RPT-004: Scheduled reports

- Priority: P1
- Send reports to configured recipients on a schedule.

### FR-RPT-005: Executive summary

- Priority: P1
- Provide high-level posture view for leadership.

## 9. User and Access Management

### FR-IAM-001: RBAC

- Priority: P0
- Role-based access control shall protect every module.

### FR-IAM-002: SSO integration

- Priority: P1
- Support SAML/OIDC integration.

### FR-IAM-003: MFA

- Priority: P1
- Privileged users must use MFA.

### FR-IAM-004: Segregation of duties

- Priority: P1
- Same user should not request and approve their own exception.

## 10. Audit Trail

### FR-AUD-001: Immutable events

- Priority: P0
- Security-relevant actions must be logged immutably.

### FR-AUD-002: Audit log search

- Priority: P1
- Users shall search audit logs by actor, action, asset, time, object type.

### FR-AUD-003: Export audit log

- Priority: P1
- Export audit logs for investigation and compliance.

## 11. Integrations

### FR-INT-001: CMDB

- Priority: P1
- Import and synchronize assets from CMDB.

### FR-INT-002: SIEM

- Priority: P1
- Send high-risk findings and audit events to SIEM.

### FR-INT-003: PAM/Vault

- Priority: P1
- Retrieve scanner credentials from secure vault/PAM.

### FR-INT-004: Email/notification

- Priority: P0
- Notify owners for assignment, SLA breach, exception expiry, scan failure.

## 12. Non-functional requirements

| Area | Requirement |
|---|---|
| Availability | 99.5% for production deployment unless otherwise specified |
| Scalability | Support at least 10,000 assets in phased rollout design |
| Security | Encrypt secrets at rest and in transit |
| Performance | Dashboard pages should load within 5 seconds for standard filters |
| Auditability | Every security-relevant change must be traceable |
| Maintainability | Scanner plugins must be modular |
| Reliability | Scan failures must be isolated; one failed asset must not fail the whole batch |
| Usability | Findings must include clear remediation guidance, not cryptic nonsense from the void |
