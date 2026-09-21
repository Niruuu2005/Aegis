# 11 - 40 Sprint / Phase Roadmap

## Assumptions

- One sprint = 2 weeks.
- Roadmap covers discovery, MVP, production readiness, scale, integrations, and maturity.
- Adjust based on team size, existing product availability, and vendor constraints.
- For ARCON-specific deployment, replace generic build tasks with configuration/integration/customization tasks where product features already exist.

## Phase 1: Discovery and Foundation

### Sprint 1 - Product discovery

Goals:

- Confirm SCM scope.
- Identify stakeholders.
- Capture business goals and compliance drivers.

Deliverables:

- Product vision
- Stakeholder map
- Initial risk register
- High-level workflow

Acceptance criteria:

- Scope approved by security, infra, compliance, and audit owners.

### Sprint 2 - Requirements baseline

Goals:

- Define functional and non-functional requirements.
- Prioritize MVP.

Deliverables:

- Requirements document
- MVP scope
- Out-of-scope list
- Glossary

Acceptance criteria:

- P0/P1 requirements signed off.

### Sprint 3 - Architecture baseline

Goals:

- Define logical and deployment architecture.

Deliverables:

- Architecture diagram
- Component responsibilities
- Deployment model
- Integration inventory

Acceptance criteria:

- Architecture reviewed by security and platform teams.

### Sprint 4 - Data model and API contract

Goals:

- Define entities and API standards.

Deliverables:

- Data model
- API contract draft
- Error model
- Pagination/filtering rules

Acceptance criteria:

- Data model supports MVP workflows.

## Phase 2: Core Platform Setup

### Sprint 5 - Project setup and CI/CD

Goals:

- Prepare repositories, build pipeline, environment structure.

Deliverables:

- Repo structure
- CI pipeline
- Dev environment
- Coding standards

Acceptance criteria:

- Basic app builds and deploys to dev.

### Sprint 6 - Authentication and RBAC

Goals:

- Implement user login, roles, permissions.

Deliverables:

- Auth service
- RBAC model
- Default roles
- Permission checks

Acceptance criteria:

- Users can access only allowed modules.

### Sprint 7 - Audit logging foundation

Goals:

- Log platform actions.

Deliverables:

- Audit event schema
- Audit middleware
- Audit search API

Acceptance criteria:

- Create/update/delete actions generate audit logs.

### Sprint 8 - Asset inventory MVP

Goals:

- Create and manage assets.

Deliverables:

- Asset CRUD
- Asset list/detail UI
- Ownership fields
- Tags

Acceptance criteria:

- Users can create, edit, view, and decommission assets.

## Phase 3: Policy and Control Management

### Sprint 9 - Asset groups

Goals:

- Group assets for policy mapping and scans.

Deliverables:

- Static groups
- Dynamic group rules
- Group membership view

Acceptance criteria:

- Assets can be grouped by environment, technology, tags.

### Sprint 10 - Policy manager MVP

Goals:

- Create policy drafts and versions.

Deliverables:

- Policy CRUD
- Draft policy version
- Policy list/detail UI

Acceptance criteria:

- Policy draft can be created and edited.

### Sprint 11 - Control library MVP

Goals:

- Add controls to policies.

Deliverables:

- Control CRUD
- Severity model
- Expected value model
- Remediation fields

Acceptance criteria:

- Controls can be added, edited, disabled.

### Sprint 12 - Policy publishing and immutability

Goals:

- Publish policy versions safely.

Deliverables:

- Publish workflow
- Immutable published versions
- Change summary
- Version history

Acceptance criteria:

- Published versions cannot be modified.

## Phase 4: Scanner MVP

### Sprint 13 - Scan orchestration foundation

Goals:

- Build scan batch/job model.

Deliverables:

- Scan batch API
- Job queue
- Job status tracking

Acceptance criteria:

- Scan jobs can be queued and tracked.

### Sprint 14 - Scanner worker framework

Goals:

- Build scanner plugin interface.

Deliverables:

- Worker registration
- Plugin SDK
- Worker heartbeat
- Timeout handling

Acceptance criteria:

- Worker can pick and complete dummy job.

### Sprint 15 - Linux scanner plugin MVP

Goals:

- Implement basic Linux configuration checks.

Deliverables:

- SSH config check
- Password policy check
- Audit service check
- Evidence capture

Acceptance criteria:

- Linux test asset produces pass/fail results.

### Sprint 16 - Windows scanner plugin MVP

Goals:

- Implement basic Windows checks.

Deliverables:

- Password policy check
- Guest account check
- RDP/NLA check
- Evidence capture

Acceptance criteria:

- Windows test asset produces pass/fail results.

## Phase 5: Findings and Risk

### Sprint 17 - Scan result storage

Goals:

- Persist control-level results and evidence.

Deliverables:

- ScanResult table/API
- Evidence hashing
- Result detail UI

Acceptance criteria:

- Every executed control stores expected/actual/evidence.

### Sprint 18 - Risk engine MVP

Goals:

- Calculate severity and risk score.

Deliverables:

- Risk formula
- Asset criticality multiplier
- Risk explanation

Acceptance criteria:

- Failed controls receive deterministic risk scores.

### Sprint 19 - Finding generation

Goals:

- Convert failures into findings.

Deliverables:

- Finding creation
- Deduplication
- Finding list/detail UI

Acceptance criteria:

- Failed scans create or update findings.

### Sprint 20 - Remediation workflow MVP

Goals:

- Assign and track remediation.

Deliverables:

- Assignment
- Status transitions
- Comments
- SLA dates

Acceptance criteria:

- Owners can update assigned findings.

## Phase 6: Exception and Reporting

### Sprint 21 - Exception request workflow

Goals:

- Allow owners to request exceptions.

Deliverables:

- Exception form
- Required fields
- Exception status

Acceptance criteria:

- Exception request is linked to finding and audited.

### Sprint 22 - Exception approval workflow

Goals:

- Approve/reject exceptions with segregation of duties.

Deliverables:

- Approval queue
- Approve/reject actions
- Expiry date handling

Acceptance criteria:

- User cannot approve own exception.

### Sprint 23 - Exception expiry automation

Goals:

- Reactivate expired risks.

Deliverables:

- Expiry job
- Notifications
- Reopen logic

Acceptance criteria:

- Expired exception reopens finding or triggers revalidation.

### Sprint 24 - Dashboard MVP

Goals:

- Provide overall visibility.

Deliverables:

- Compliance score
- Findings by severity
- Scan success rate
- Top failing controls

Acceptance criteria:

- Dashboard reflects latest scans and findings.

## Phase 7: Reports and Integrations

### Sprint 25 - Compliance reports

Goals:

- Generate compliance reports.

Deliverables:

- PDF report
- CSV export
- Filtered report generation

Acceptance criteria:

- Report includes assets, policies, results, findings.

### Sprint 26 - Audit and exception reports

Goals:

- Support audit evidence.

Deliverables:

- Audit activity report
- Exception report
- Evidence export

Acceptance criteria:

- Auditor can review full exception history.

### Sprint 27 - Notification service

Goals:

- Notify users about assignments and deadlines.

Deliverables:

- Email templates
- Event-based notifications
- SLA reminders

Acceptance criteria:

- Owners receive assignment and SLA notifications.

### Sprint 28 - Ticketing integration

Goals:

- Sync findings with ticketing system.

Deliverables:

- Ticket create/update
- External ticket ID
- Sync error handling

Acceptance criteria:

- Critical finding creates external ticket.

## Phase 8: Enterprise Integrations

### Sprint 29 - CMDB integration

Goals:

- Import asset inventory from CMDB.

Deliverables:

- CMDB connector
- Field mapping
- Sync logs

Acceptance criteria:

- CMDB assets imported with owner and criticality.

### Sprint 30 - Vault/PAM integration

Goals:

- Retrieve scanner credentials securely.

Deliverables:

- Vault connector
- Credential reference model
- Secret masking

Acceptance criteria:

- Scanner runs without storing plaintext credentials locally.

### Sprint 31 - SIEM integration

Goals:

- Send high-risk events to SIEM.

Deliverables:

- Event forwarding
- Webhook/syslog option
- Retry queue

Acceptance criteria:

- Critical finding event appears in SIEM.

### Sprint 32 - SSO/MFA hardening

Goals:

- Improve enterprise identity controls.

Deliverables:

- SAML/OIDC config
- MFA enforcement for privileged roles
- Session policy

Acceptance criteria:

- Privileged access requires MFA.

## Phase 9: Scale and Hardening

### Sprint 33 - Performance optimization

Goals:

- Improve dashboard, findings, and scan performance.

Deliverables:

- Query optimization
- Indexes
- Caching
- Load testing

Acceptance criteria:

- Performance targets met for agreed dataset.

### Sprint 34 - Scanner scale-out

Goals:

- Support distributed scanner workers.

Deliverables:

- Worker zone mapping
- Concurrency controls
- Worker autoscaling design

Acceptance criteria:

- Multiple scanner nodes process scans safely.

### Sprint 35 - Evidence storage optimization

Goals:

- Optimize large-scale evidence retention.

Deliverables:

- Evidence archival
- Compression
- Retention policy

Acceptance criteria:

- Old evidence follows retention rules.

### Sprint 36 - Security hardening

Goals:

- Complete platform security review.

Deliverables:

- Pen test fixes
- Threat model updates
- Secret handling review
- RBAC review

Acceptance criteria:

- No open critical/high security issues.

## Phase 10: Production Readiness and Maturity

### Sprint 37 - DR and backup validation

Goals:

- Validate restore and recovery.

Deliverables:

- Backup runbook
- Restore test
- DR plan

Acceptance criteria:

- Restore test completed successfully.

### Sprint 38 - UAT and training

Goals:

- Train users and validate workflows.

Deliverables:

- User training deck/material
- UAT scripts
- Feedback log

Acceptance criteria:

- UAT signed off.

### Sprint 39 - Production pilot

Goals:

- Roll out to limited production scope.

Deliverables:

- Pilot asset group
- Pilot scan schedule
- Pilot report
- Issue log

Acceptance criteria:

- Pilot completes with accepted results.

### Sprint 40 - Full production rollout

Goals:

- Expand to agreed production scope.

Deliverables:

- Production deployment
- Monitoring dashboards
- Operational handover
- Final documentation

Acceptance criteria:

- Operations team accepts handover.
- Security/compliance team accepts reporting.
- Rollout success metrics achieved.

## Optional post-40 maturity backlog

- Cloud posture controls
- Kubernetes controls
- Continuous drift detection
- Advanced risk scoring
- AI-assisted remediation suggestions
- Self-service owner dashboards
- Control simulation before publishing
- Policy-as-code repository
- Automated safe remediation with approvals
- Executive risk forecasting
