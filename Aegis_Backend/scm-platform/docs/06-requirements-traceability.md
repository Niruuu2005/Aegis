# Requirements Traceability

## 1. Purpose

This matrix links the source documentation requirements to generated execution artifacts. It is intended to become the basis for Jira/Azure Boards import or sprint planning.

## 2. P0 requirements

| Requirement | Source | Artifact coverage |
|---|---|---|
| Create assets manually | FR-AST-001 | Backlog STORY-006, schema `assets`, OpenAPI `/assets` |
| Asset grouping | FR-AST-003 | Backlog STORY-007, schema `asset_groups`, `asset_group_members` |
| Asset ownership | FR-AST-005 | Backlog STORY-006, schema owner fields |
| Create policy | FR-POL-001 | Backlog STORY-008, schema `policies`, OpenAPI `/policies` |
| Version policies | FR-POL-002 | Backlog STORY-008, schema `policy_versions`, ADR-0002 |
| Control library | FR-POL-003 | Backlog STORY-009, schema `controls` |
| Control severity | FR-POL-005 | Backlog STORY-009, enum `severity_level` |
| Manual scan | FR-SCN-001 | Backlog STORY-010, schema `scan_batches`, OpenAPI `/scans` |
| Scheduled scan | FR-SCN-002 | Backlog production extension, schema-ready through `scan_batches.trigger_type` |
| Secure scan credentials | FR-SCN-003 | Backlog STORY-011, migration strategy, security analysis |
| Scan status | FR-SCN-004 | Backlog STORY-010, enum `scan_status` |
| Evidence capture | FR-SCN-007 | Backlog STORY-012, schema `scan_results` |
| Generate finding | FR-RSK-001 | Backlog STORY-014, schema `findings` |
| Risk scoring | FR-RSK-002 | Backlog STORY-013, package `risk-engine` |
| Finding status | FR-RSK-004 | Backlog STORY-014, enum `finding_status` |
| Assign owner | FR-REM-001 | Backlog STORY-015, schema `remediation_tasks` |
| Comments/evidence | FR-REM-002 | Backlog STORY-015, schema-ready |
| Revalidation | FR-REM-003 | Backlog STORY-015, OpenAPI `/findings/{id}/revalidate` |
| Request exception | FR-EXC-001 | Backlog STORY-016, schema `exception_requests` |
| Exception fields | FR-EXC-002 | Backlog STORY-016, schema required fields |
| Approval workflow | FR-EXC-003 | Backlog STORY-016, schema `exception_approvals` |
| Expiry handling | FR-EXC-004 | Backlog STORY-017 |
| Compliance dashboard | FR-RPT-001 | Backlog STORY-018 |
| Audit report | FR-RPT-002 | Backlog STORY-019, schema `reports` |
| RBAC | FR-IAM-001 | Backlog STORY-004, schema roles/permissions, seed migration |
| Immutable events | FR-AUD-001 | Backlog STORY-005, schema `audit_events` |
| Notifications | FR-INT-004 | Backlog STORY-020 |

## 3. P1 requirements

| Requirement | Source | Artifact coverage |
|---|---|---|
| Bulk import assets | FR-AST-002 | Backlog STORY-101 |
| Asset lifecycle | FR-AST-004 | Schema `asset_status`, soft-decommission strategy |
| Framework mapping | FR-POL-004 | Schema `framework_mappings`, STORY-102 |
| Remediation guidance | FR-POL-006 | Schema `controls.remediation`, `controls.rollback` |
| Scan retry | FR-SCN-005 | Schema `scan_jobs.retry_count`, operations runbook |
| Scan throttling | FR-SCN-006 | `.env.example`, operations scanner config |
| Finding deduplication | FR-RSK-003 | Backlog STORY-014, schema partial unique index |
| SLA calculation | FR-RSK-005 | Backlog STORY-104 |
| Ticket integration | FR-REM-004 | Backlog STORY-105, schema `remediation_tasks.external_ticket_id` |
| Exception report | FR-EXC-005 | Backlog reporting extension |
| Trend report | FR-RPT-003 | Backlog EPIC-REPORTING |
| Scheduled reports | FR-RPT-004 | Schema `report_schedules` |
| Executive summary | FR-RPT-005 | Backlog EPIC-REPORTING |
| SSO integration | FR-IAM-002 | Backlog STORY-108 |
| MFA | FR-IAM-003 | `.env.example`, STORY-108 |
| Segregation of duties | FR-IAM-004 | Backlog STORY-016, security tests |
| Audit search/export | FR-AUD-002/003 | OpenAPI `/audit-events`, QA plan |
| CMDB | FR-INT-001 | Backlog STORY-101 |
| SIEM | FR-INT-002 | Backlog STORY-107 |
| PAM/Vault | FR-INT-003 | Backlog STORY-106 |

## 4. Non-functional requirements

| Area | Requirement | Artifact coverage |
|---|---|---|
| Availability | 99.5 percent target | Operations runbook, DR plan |
| Scalability | 10,000 assets phased design | QA performance targets, schema indexes |
| Security | Encrypt secrets at rest/in transit | Security analysis, migration strategy |
| Performance | Dashboard under 5 seconds | QA performance targets |
| Auditability | Trace every security-relevant change | Audit schema, backlog STORY-005 |
| Maintainability | Modular scanner plugins | Repo structure, ADR-0003 |
| Reliability | Isolate scan failures | Scanner backlog and operations runbook |
| Usability | Clear remediation guidance | Control schema and backlog |
