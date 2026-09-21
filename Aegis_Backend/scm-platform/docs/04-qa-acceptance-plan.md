# QA and Acceptance Plan

## 1. Quality goals

- Verify end-to-end SCM workflows.
- Validate security and RBAC.
- Ensure scanner accuracy and deterministic evidence.
- Prevent regression in risk scoring and workflow transitions.
- Confirm reports are audit-ready.
- Validate integrations without blocking core workflows.
- Prove production readiness before pilot.

## 2. Test pyramid

| Test layer | Scope |
|---|---|
| Unit | Policy validation, control evaluation, risk score, SLA, status transitions |
| Integration | DB, queue, APIs, scanner workers, evidence store, report generation |
| E2E | Asset to policy to scan to finding to remediation to report |
| Security | Auth, RBAC, object authorization, injection, XSS, secrets, CSRF, rate limits |
| Performance | Dashboard, findings filters, scan batch throughput, reports, audit search |
| UAT | Business acceptance for security, compliance, asset owners, auditors |

## 3. MVP acceptance scenarios

| ID | Scenario | Expected result |
|---|---|---|
| QA-001 | Create asset as Security Admin | Asset exists, required fields validated, audit event created |
| QA-002 | Create static asset group | Selected assets are grouped and visible |
| QA-003 | Create dynamic group | Rule preview returns expected assets |
| QA-004 | Create policy draft | Draft version exists and can be edited |
| QA-005 | Publish policy version | Published version is immutable and audited |
| QA-006 | Add control | Control stores severity, expected value, check logic, remediation |
| QA-007 | Run manual scan | Batch queued, jobs created, status visible |
| QA-008 | Scanner returns pass/fail | Results store expected, actual, evidence hash, worker identity |
| QA-009 | Generate finding | Failed result creates or updates finding |
| QA-010 | Risk scoring | Score is deterministic and explainable |
| QA-011 | Remediation update | Owner changes status and comment is audited |
| QA-012 | Revalidation closes finding | Passing rescan closes finding with evidence |
| QA-013 | Request exception | Required fields enforced and request audited |
| QA-014 | Approve exception | Approver can approve; requester cannot approve own request |
| QA-015 | Expire exception | Finding reopens or revalidation starts and owner is notified |
| QA-016 | Generate compliance report | Report includes filters, metadata, assets, policies, results, findings |
| QA-017 | Dashboard | Compliance score, scan coverage, findings, and failing controls match data |

## 4. Security acceptance scenarios

| ID | Test | Expected |
|---|---|---|
| SEC-001 | Auditor edits policy | 403 forbidden |
| SEC-002 | Asset owner approves own exception | 403 forbidden |
| SEC-003 | Report viewer starts scan | 403 forbidden |
| SEC-004 | User downloads unauthorized report | 403 forbidden and audit/security event |
| SEC-005 | SQL injection in filters | Validation error or safe empty result |
| SEC-006 | Stored XSS in comments/evidence | Output escaped/sanitized |
| SEC-007 | Secret value in scanner logs | Value masked or absent |
| SEC-008 | Expired token | 401 unauthorized |
| SEC-009 | Privileged role without MFA when enabled | Login or privilege elevation blocked |
| SEC-010 | Scanner service account opens UI | 403 forbidden |

## 5. Scanner acceptance

Every scanner plugin must include:

- Pass case.
- Fail case.
- Not applicable case.
- Error case.
- Timeout case.
- Evidence validation.
- Secret masking test.
- Retry behavior test where applicable.

Golden assets:

| Asset | Expected |
|---|---|
| linux-good-01 | 95 percent or better compliant |
| linux-bad-01 | Root login, password, and audit controls fail |
| linux-unreachable-01 | Connection failure, no compliance failure |
| windows-good-01 | Guest disabled, password policy compliant, NLA enabled |
| windows-bad-01 | Guest, password history, or NLA failure |

## 6. Performance targets

| Scenario | Target |
|---|---|
| Dashboard with 10,000 assets | Under 5 seconds for common filters |
| Findings list with filters | Under 3 seconds |
| 1,000 asset scan batch | Completes within agreed scan window |
| Compliance report | Under 2 minutes for standard report |
| Audit log search | Under 10 seconds for 90-day window |

## 7. Release sign-off gate

A release can proceed when:

- P0 bugs = 0.
- Critical/high security bugs = 0.
- Test pass rate is at least 95 percent.
- Migration validation has passed.
- Rollback plan is approved.
- UAT sign-off is complete for release scope.
- Operations runbook and monitoring are updated.

## 8. Test data rules

Use synthetic data only:

- 100 users.
- 20 roles/groups.
- 10,000 assets.
- 50 policies.
- 5,000 controls.
- 1,000,000 scan results.
- 100,000 findings.
- 5,000 exceptions.

Do not use real hostnames, IP addresses, user data, credentials, or production evidence in test data.
