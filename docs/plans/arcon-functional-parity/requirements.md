# Functional requirements and traceability

Parent: [Implementation plan](README.md)  
Validation: [Acceptance tests](acceptance.md)  
Status: Planning baseline, 2026-09-22. No row below is marked qualified by this document.

## 1. How to use this register

This register carries forward every `FR-*` requirement in [the existing functional requirements](../../../backend/arcon_scm_docs/02-functional-requirements.md), including requirements described as P1 there. The old priority labels do not make a required reference capability optional. New `PAR-*` rows cover correctness, lifecycle, content and deployment gaps absent from that list.

During P0, give each row a named owner, scope decision, evidence source and current implementation status. Allowed statuses: `unverified`, `partial`, `defective`, `implemented-unqualified`, `qualified`, `blocked`, `not-required`. Default here is `unverified`; repository code and earlier passing tests are not live qualification. `Not-required` requires an explicit scoped-release rationale; it cannot establish full reference parity.

For qualification, record: requirement ID, reference version/source, target/platform/profile, implementation commit and image digest, migration version, test IDs, execution mode, dated evidence links, remaining limitations and reviewer. One test execution does not qualify every platform or provider supported by a generic adapter.

## 2. Existing functional requirements: complete mapping

| Requirement | Required behavior / qualification detail | Delivery phase | Acceptance |
|---|---|---|---|
| FR-AST-001 | Authorized manual asset creation; validated hostname/address, technology, owner and criticality | P3 | AT-14, AT-31 |
| FR-AST-002 | CSV, XLSX and API import; per-row errors, deduplication, repeat-import semantics | P3/P6 | AT-14, AT-34 |
| FR-AST-003 | Static/dynamic groups; safe predicates, previews, membership and assignment evaluation | P3 | AT-14, AT-15 |
| FR-AST-004 | Active/inactive/suspended/decommissioned lifecycle; preserve historic assessments and stop disallowed work | P3 | AT-14, AT-18 |
| FR-AST-005 | Primary/fallback production owners; reassignment and notification behavior | P3/P6 | AT-14, AT-18, AT-36 |
| FR-POL-001 | Create and edit policy drafts through UI/API with access control | P3 | AT-15, AT-31 |
| FR-POL-002 | Immutable published policy/control versions; exact-version assessment provenance | P1/P3 | AT-05, AT-15, AT-16 |
| FR-POL-003 | Reusable validated control library, parameters and compatible collectors | P3/P7 | AT-16, AT-17, AT-37 |
| FR-POL-004 | Versioned framework crosswalks with mapping strength, rationale and incomplete-coverage disclosure | P3/P5 | AT-17, AT-28 |
| FR-POL-005 | Supported severity levels consistently validated and displayed | P3 | AT-17, AT-18 |
| FR-POL-006 | Versioned remediation guidance, validation and rollback limitations linked to control | P3/P4/P7 | AT-17, AT-20, AT-23, AT-38 |
| FR-SCN-001 | Manual single-asset/group/assignment scans with actor scope and pinned targets | P2/P3 | AT-09, AT-12, AT-15 |
| FR-SCN-002 | Scheduled scans; timezones, DST, missed/overlapping runs and restart behavior | P2 | AT-13 |
| FR-SCN-003 | Scoped secure credential references, transport trust, masking and rotation | P1/P2/P6 | AT-08, AT-09, AT-33 |
| FR-SCN-004 | Truthful job/batch state, partial errors and cancellation; no completed claim before durable results | P1/P2 | AT-04, AT-11, AT-12 |
| FR-SCN-005 | Classified retries with bounded backoff, durable attempts and restart recovery | P2 | AT-11, AT-12, AT-41 |
| FR-SCN-006 | Per-target/zone/global concurrency limits and backpressure | P2/P8 | AT-12, AT-42 |
| FR-SCN-007 | Actual/expected values, source, time, scanner identity, version and verifiable evidence | P1/P2 | AT-01, AT-05, AT-09, AT-10 |
| FR-RSK-001 | Verified failed controls create scoped findings; errors remain collection issues | P1/P3 | AT-04, AT-06, AT-18 |
| FR-RSK-002 | Versioned deterministic explainable severity/criticality-based risk | P3 | AT-18 |
| FR-RSK-003 | Stable asset/control/version deduplication, retry idempotency and policy-upgrade behavior | P1/P3 | AT-05, AT-06, AT-18 |
| FR-RSK-004 | Enforced finding state machine shared by all consumers; no unsupported manual closure | P1/P3/P4 | AT-04, AT-18, AT-22, AT-24 |
| FR-RSK-005 | SLA calculation, configured calendars, escalation and authorized pause/exception semantics | P3/P6 | AT-18, AT-25, AT-36 |
| FR-REM-001 | Assign findings to authorized owners/groups with fallback and audit | P3 | AT-18, AT-31 |
| FR-REM-002 | Comments, attachments and fix evidence with access, integrity, size/type and safe download controls | P3/P4 | AT-18, AT-24, AT-43 |
| FR-REM-003 | Independent successful revalidation, or reviewed evidence for explicitly manual controls, before closure | P1/P4 | AT-04, AT-22, AT-24 |
| FR-REM-004 | Real ticket create/update/status reconciliation without unverified finding closure | P6 | AT-35 |
| FR-EXC-001 | Request scoped exceptions for individual or selected groups of findings | P4 | AT-24 |
| FR-EXC-002 | Enforce justification, compensating control, risk owner, scope and expiry | P4 | AT-24 |
| FR-EXC-003 | Authorized independent approvals, configured stages, rejection and change requests | P4 | AT-24, AT-31 |
| FR-EXC-004 | Durable expiry/revocation/renewal, restart recovery and appropriate reassessment | P4 | AT-25 |
| FR-EXC-005 | Active/expired/expiring/rejected/revoked exception reports reconcile with the workflow | P5 | AT-25, AT-28, AT-29 |
| FR-RPT-001 | Truthful compliance/risk/coverage dashboard, consistent filters and actor scope | P1/P5 | AT-02, AT-03, AT-28, AT-31 |
| FR-RPT-002 | PDF/CSV/XLSX audit evidence exports with snapshot, scope and result provenance | P5 | AT-28, AT-29, AT-30 |
| FR-RPT-003 | Historical trends derived from observations with gaps/baseline changes disclosed | P5 | AT-26 |
| FR-RPT-004 | Scheduled report generation and delivery; permissions, retry and idempotency | P5/P6 | AT-29, AT-36 |
| FR-RPT-005 | Executive summary using accurate risk, coverage, exception and trend data | P5 | AT-28, AT-29 |
| FR-IAM-001 | Server-side role/action/object scope across all APIs, jobs, aggregates and exports | P1/P6 | AT-08, AT-31, AT-32 |
| FR-IAM-002 | Genuine SAML/OIDC federation as required by frozen reference scope; explicit support matrix | P6 | AT-32 |
| FR-IAM-003 | Privileged MFA and session/elevation controls, including break-glass audit | P1/P6 | AT-08, AT-32 |
| FR-IAM-004 | Separation of request/approval/execution authority enforced in backend, including bulk operations | P1/P4 | AT-08, AT-19, AT-24 |
| FR-AUD-001 | Append-only application permissions, canonical hash verification, ordered concurrent writes and retained evidence | P1/P5 | AT-07, AT-30 |
| FR-AUD-002 | Scoped audit search by actor/action/asset/time/object with pagination | P5 | AT-30, AT-31, AT-42 |
| FR-AUD-003 | Scoped audit export with integrity validation and retention behavior | P5 | AT-29, AT-30, AT-43 |
| FR-INT-001 | Real CMDB synchronization, field ownership, conflict handling, deletion/decommissioning and reconciliation | P6 | AT-34 |
| FR-INT-002 | SIEM export and downstream read-back, retries/backpressure and observable delivery failures | P6 | AT-36 |
| FR-INT-003 | Qualified PAM/vault provider credential lifecycle; no implicit equivalence across vendors | P2/P6 | AT-09, AT-33 |
| FR-INT-004 | Assignment/SLA/expiry/scan-failure notifications, scoped recipients and retry/deduplication | P4/P6 | AT-25, AT-36 |

## 3. Additional mandatory engineering requirements

These are AEGIS correctness/delivery requirements; the table does not assert that ARCON implements the same internal mechanism.

| ID | Requirement | Phase | Acceptance |
|---|---|---|---|
| PAR-001 | Reference capability/version register; include unknown and unsupported features; no unverifiable parity percentages | P0/P9 | AT-45 |
| PAR-002 | Distinct assessment, freshness, finding and exception semantics; denominator includes unknown coverage | P1 | AT-01, AT-02, AT-03, AT-04 |
| PAR-003 | Server-established live/demo provenance; no fixture fallback or live UI fallback into seeded data | P1 | AT-01, AT-07, AT-31 |
| PAR-004 | Exact asset-assignment-policy-control binding, ordered and idempotent ingestion | P1/P2 | AT-05, AT-06, AT-10 |
| PAR-005 | Enrolled/revocable asset-bound agent identities; no administrator-equivalent ingestion secrets | P1/P2 | AT-08, AT-10 |
| PAR-006 | Durable leased/fenced/abortable execution; no long database transaction during remote collection | P2/P4 | AT-11, AT-12, AT-21, AT-41 |
| PAR-007 | Authorized durable live remediation with prechecks, approval binding and independent validation | P4 | AT-19, AT-20, AT-21, AT-22 |
| PAR-008 | Capture original state and qualify rollback; handle ambiguous/partial writes safely | P4 | AT-21, AT-23, AT-38 |
| PAR-009 | Measured history and authentic change-event ingestion, periodic reconciliation and bounded detection | P5 | AT-26, AT-27 |
| PAR-010 | Complete selected benchmark/version content and explicit manual/unsupported coverage | P3/P7 | AT-16, AT-17, AT-37 |
| PAR-011 | Version-specific platform/collector/remediation compatibility, including additional reference technologies | P7 | AT-09, AT-37, AT-38, AT-45 |
| PAR-012 | Versioned configurable task/approval workflows; in-flight workflows keep original rules | P3/P4/P6 | AT-15, AT-19, AT-24, AT-25 |
| PAR-013 | Shared historical reporting snapshot, calculation versions, integrity and scope | P5 | AT-28, AT-29, AT-30 |
| PAR-014 | Genuine provider integrations; durable outbox/inbox, retries, idempotency and external read-back | P6 | AT-32, AT-33, AT-34, AT-35, AT-36 |
| PAR-015 | One canonical shipped UI; honest user states, role workflows and accessible operations | P0/P1/P8/P9 | AT-31, AT-39, AT-44 |
| PAR-016 | Discoverable CI, isolated tests, clean install/upgrade/migration compatibility and qualified runtime configuration | P0/P8 | AT-39, AT-40 |
| PAR-017 | Recover database, evidence, reports and required keys; qualify actual supported deployment topology | P8 | AT-40, AT-41 |
| PAR-018 | Workload/latency/detection/retention targets measured on declared infrastructure | P0/P8 | AT-27, AT-42 |
| PAR-019 | Declared organization/tenant boundary enforced on every resource, job, aggregate and export | P0/P1/P6 | AT-08, AT-31, AT-43 |
| PAR-020 | Security review, credential/log safety, artifact/attachment access and content integrity | P1/P6/P8 | AT-08, AT-30, AT-33, AT-43 |
| PAR-021 | Actual Linux/Windows core lifecycle, role UAT, independent reference comparison and bounded pilot | P4/P9 | AT-44, AT-45, AT-46 |

## 4. Non-functional requirements inherited from the project

| Existing target | Treatment | Phase / acceptance |
|---|---|---|
| Availability 99.5% | Proposed service objective, not established by a short test; define measurement window and outage accounting, instrument pilot and operations | P0/P8/P9; AT-41, AT-46 |
| 10,000 assets | Frozen design dataset and topology; distinguish metadata-scale tests from actual remote scan capacity | P0/P8; AT-42 |
| Encryption at rest/in transit | Scoped secrets and transport verification, key rotation/recovery and protected evidence storage | P1/P2/P6/P8; AT-08, AT-09, AT-33, AT-41, AT-43 |
| Dashboard within five seconds | P95 browser gate on the frozen dataset and concurrency; includes fetch and render | P8; AT-42 |
| Every security-relevant change traceable | Canonical audit generation and tamper verification across API, workers, agents and integrations | P1/P5; AT-07, AT-30 |
| Modular plugins | One tested typed collector/evidence contract and explicit supported rules | P2/P7; AT-09, AT-17, AT-37 |
| One failed asset does not fail entire batch | Explicit partial outcomes, cancellation/retries and lease recovery | P2/P8; AT-11, AT-12, AT-41 |
| Clear remediation guidance | Explain target setting, expected effect, prerequisites, impact, rollback support and validation | P3/P4/P7; AT-17, AT-20, AT-38, AT-44 |

## 5. Required capability-matrix row format

The implementation team creates one row per reference capability and supported combination. Do not collapse all operating systems or providers into one checked box.

```text
capability_id:
requirement_ids:
reference_product_edition_version:
reference_source_revision_or_demo_date:
reference_expected_behavior:
scope_status: required | optional | not-required | unknown
scope_rationale:
platform_product_build:
benchmark_revision_profile_and_recommendation_ids:
collector_and_content_versions:
assessment_mode: agentless | enrolled-agent | manual
remediation_support: automated | advisory-only | unsupported
implementation_status:
accountable_owner:
acceptance_ids:
release_commit_and_image:
last_qualified_at:
evidence_links:
known_limitations:
```

All 48 existing functional requirement IDs are carried forward above. The 21 additional requirements supplement them. Before M2, expand any grouped platform/provider/reference rows into concrete qualified combinations and resolve all `unknown` mandatory scope decisions.
