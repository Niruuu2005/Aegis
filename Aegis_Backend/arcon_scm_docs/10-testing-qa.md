# 10 - Testing and QA

## 1. Testing goals

- Verify core SCM workflows.
- Validate security and RBAC.
- Ensure scanner accuracy.
- Prevent regression in risk scoring.
- Confirm report correctness.
- Validate integrations.
- Prove production readiness.

## 2. Test types

| Test type | Purpose |
|---|---|
| Unit tests | Validate functions/classes in isolation |
| Integration tests | Validate DB, queue, APIs, scanner plugins together |
| End-to-end tests | Validate full user workflows |
| Security tests | Validate auth, RBAC, input handling, secret masking |
| Performance tests | Validate scale and response time |
| Regression tests | Ensure old features still work |
| UAT | Validate business acceptance |

## 3. Unit test coverage areas

- Policy validation
- Control evaluation
- Risk score calculation
- SLA calculation
- Status transitions
- Exception expiry logic
- Asset grouping rules
- Report filter logic
- API request validation

## 4. Scanner test strategy

### 4.1 Golden test assets

Create known-good and known-bad test assets.

Example Linux assets:

| Asset | Expected result |
|---|---|
| linux-good-01 | 95%+ compliant |
| linux-bad-01 | Root login fail, password fail, audit fail |
| linux-unreachable-01 | Connection failure |

### 4.2 Control test cases

For every control:

- Expected pass case
- Expected fail case
- Not applicable case
- Error case
- Evidence validation

## 5. Functional test cases

### TC-001: Create asset

Steps:

1. Login as Security Admin.
2. Create Linux asset with valid fields.
3. Save.

Expected:

- Asset is created.
- Audit event is created.
- Asset appears in inventory.

### TC-002: Create and publish policy

Steps:

1. Create policy draft.
2. Add controls.
3. Publish version.

Expected:

- Version number increments.
- Published policy is immutable.
- Audit event is created.

### TC-003: Run manual scan

Steps:

1. Select asset group.
2. Select policy version.
3. Start scan.

Expected:

- Scan batch is queued.
- Jobs are created.
- Results appear after completion.

### TC-004: Generate finding from failed control

Expected:

- Failed result creates finding.
- Finding severity matches risk calculation.
- Owner assigned.

### TC-005: Close finding after remediation

Steps:

1. Fix asset configuration.
2. Run revalidation scan.

Expected:

- Control passes.
- Finding moves to closed.
- Evidence stored.

### TC-006: Request exception

Steps:

1. Asset owner requests exception.
2. Adds justification and expiry date.

Expected:

- Exception status is requested.
- Approver receives notification.
- Audit event created.

### TC-007: Approve exception

Expected:

- Finding status becomes exception approved.
- SLA pause/suppression follows business rule.
- Exception appears in report.

### TC-008: Expired exception

Expected:

- Expired exception reactivates finding.
- Owner is notified.
- Audit event created.

## 6. RBAC test cases

| Test | Expected |
|---|---|
| Auditor tries to edit policy | Forbidden |
| Asset owner approves own exception | Forbidden |
| Report viewer runs scan | Forbidden |
| Security admin generates report | Allowed |
| Scanner service account opens UI | Forbidden |

## 7. API test cases

- Pagination works.
- Invalid filters return validation error.
- Unauthorized request returns 401.
- Forbidden request returns 403.
- Missing object returns 404.
- Duplicate asset returns conflict.
- Bulk import returns row-level errors.

## 8. Performance test scenarios

| Scenario | Target |
|---|---|
| Load dashboard with 10,000 assets | Under 5 seconds for common filters |
| Run 1,000 asset scan batch | Completes within defined scan window |
| Findings list with filters | Under 3 seconds |
| Generate compliance report | Under 2 minutes for standard report |
| Audit log search | Under 10 seconds for 90-day window |

## 9. Security test cases

- SQL injection in search filters.
- Stored XSS in comments.
- Unauthorized report download.
- Direct object reference to another team's asset.
- Secret value leakage in logs.
- Token expiry enforcement.
- MFA required for privileged role.
- CSRF if browser cookie sessions are used.

## 10. Test data

Create synthetic data:

- 100 users
- 20 roles/groups
- 10,000 assets
- 50 policies
- 5,000 controls
- 1 million scan results
- 100,000 findings
- 5,000 exceptions

Synthetic data should not contain real hostnames, IPs, or secrets. Humanity already has enough breach reports.

## 11. UAT acceptance checklist

- [ ] Users can onboard assets.
- [ ] Policies can be created and published.
- [ ] Scans run successfully.
- [ ] Findings are accurate.
- [ ] Remediation workflow is usable.
- [ ] Exceptions work with approvals.
- [ ] Reports meet audit needs.
- [ ] Dashboard is understandable.
- [ ] Notifications reach owners.
- [ ] Access control is acceptable.

## 12. Release sign-off

Release can proceed when:

- P0 bugs = 0
- Critical/high security bugs = 0
- Test pass rate >= 95%
- UAT sign-off completed
- Performance targets met or formally accepted
- Rollback plan approved
- Operations runbook updated
