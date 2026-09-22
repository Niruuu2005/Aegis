# AEGIS functional parity implementation plan

Date: 2026-09-22  
Status: Planned; implementation and qualification are not complete.  
Purpose: Make AEGIS deliver demonstrably correct SCM workflows and establish functional parity with an explicitly identified ARCON SCM reference scope.

This is the execution plan for the existing repository, not a fresh-build roadmap. It supersedes the sequencing and release criteria of the older generic 40-sprint roadmap for this effort. Existing modules should be repaired and qualified before replacements are considered. Nothing in this plan certifies current parity, benchmark completeness, or production readiness.

- [Requirements and capability traceability](requirements.md)
- [Acceptance tests, lab, and release gates](acceptance.md)

## 1. Outcome and claim boundaries

The target workflow is:

`Inventory -> baseline assignment -> assessment -> evidence -> finding/risk -> remediation or exception -> independent reassessment -> reporting/audit`

Functional equivalence means comparable outcomes, configurable workflows, technology coverage, and failure handling for the agreed reference use cases. Identical source code, internal architecture, visual design, or implementation language is unnecessary.

Public ARCON material establishes broad capability categories, not a complete conformance specification. Use the [ARCON SCM product page](https://arconnet.com/security-compliance-management/) as a discovery source. Record the reference edition/version, documentation revision, demonstration observations, and supported technology matrix before making specific parity claims. The local [ARCON study pack](../../../backend/arcon_scm_docs/README.md) explicitly disclaims authoritative vendor internals.

Three distinct milestones apply:

| Milestone | Meaning | Required gates |
|---|---|---|
| M1: Working core | A real Linux and Windows lifecycle, including failures, remediation and exceptions, works through the shipped console | P0-P4; all M1 tests |
| M2: Verified functional parity for scope | All mandatory capabilities, platforms, benchmarks, integrations, and reference scenarios in the frozen matrix are qualified | P0-P7 and P9 functional/reference gates |
| M3: Production qualified for scope | M2 plus deployment, security, workload, recovery, migration, and operational evidence | P8 and P9 operational/pilot gates |

M1 is deliberately a subset. Missing ARCON reference access permits an AEGIS functional qualification result, but blocks a verified ARCON-equivalence claim. Unknown reference requirements remain unknown; they cannot silently become exclusions. Adding required platforms or workflows expands the backlog and validation matrix.

## 2. Evidence from the current repository

These observations are starting points, not a complete security audit. The previous review ran 17 targeted unit tests successfully and reproduced key defects in isolation; it did not run a complete live qualification. Recheck against the implementation commit before starting each work package.

| Finding | Repository evidence | Planned treatment |
|---|---|---|
| SSH remediation imports an unavailable function; no Windows execution branch in that dispatcher | `packages/scanner-plugins/remediation.js`, `ssh-linux.js` | P2 transport repair; P4 governed execution |
| Endpoint agent contains hardcoded passes and compliant defaults for missing SSH settings | `apps/endpoint-agent/index.js` | P1 remove false results; P2 real collection |
| Drift history and velocity are derived from constants rather than measured history | `apps/api-server/src/drift.js` | P1 return unavailable; P5 measured history |
| Framework matrix infers pass from no open finding and gives empty frameworks 100% | `apps/api-server/src/compliance-frameworks.js` | P1 shared assessment semantics |
| Fixture remediation can advance findings to pending validation | `apps/api-server/src/app.js` | P1 isolate simulation and restrict transitions |
| Scanner failed-result path can close a finding already pending validation | `apps/scanner-worker/index.js`, `upsertFinding()` and its failed-evaluation caller | P1 shared transition service and failed-revalidation regression |
| Seven JSON benchmark profiles contain 35 entries; RHEL contains unsupported rules and a mismatched expected-value shape | `packages/benchmark-engine/profiles/`, `packages/scanner-plugins/ssh-linux.js` | P3 contract validation; P7 complete selected profiles |
| Importer attempts to upsert published version 1 and its controls | `scripts/import-benchmarks.js` | P3 append new immutable versions; test repeated imports |
| Agent ingestion can select unrelated policies/controls and collapses result states | `apps/api-server/src/agent.js` | P1 strict assignment/provenance and shared ingestion |
| Lab identity provider issues local codes and simulated identities | `packages/integrations/idp.js` | P1 disable outside demo; P6 real federation |
| Root UI and container UI are different applications | `frontend/`, `backend/scm-platform/apps/web-ui/`, Compose configuration | P0 canonical UI decision; P8 shipped-image tests |
| Main UI can substitute seed data/demo login when API calls fail | `frontend/src/services/api.ts` | P1 explicit demo mode only; live outages remain visible |
| CI workflow is below a nested project directory | `backend/scm-platform/.github/workflows/ci.yml` | P0 wire root-repository CI with correct working directories |
| Drift batch insertion does not match migration-defined columns; existing hash-chain verification checks links without recomputing payload hashes | `drift.js`, `store.js`, initial schema | P5 real-schema drift tests and canonical integrity verification |
| Deployment templates disagree on migrations, API upstream names and runtime database/production configuration | Compose and Kubernetes templates | P8 clean-install/upgrade proof for each supported topology |

Backend paths above are relative to `backend/scm-platform/` unless specified. Treat existing assets/policies/findings, RBAC, reports, scanners, integrations, and queues as reusable implementations requiring validation. Do not equate the existence of a module or table with working functionality.

## 3. Working scope and decisions

These defaults allow engineering to proceed without waiting on optional product preferences. P0 records exact versions and any substitutions; unresolved external qualification inputs block only the relevant gate.

| Decision | Working default | Completion point / accountable role |
|---|---|---|
| Canonical UI | `frontend/`; compare the legacy UI for unique workflows before switching deployment | P0, UI lead |
| Core technology scope | Ubuntu 22.04/24.04, RHEL 9, Windows Server 2019/2022; M1 uses one Ubuntu and one Windows Server 2022 VM | P0 lab manifest, platform and QA leads |
| First expanded technology scope | PostgreSQL 16, MySQL 8, Oracle 19c, Cisco IOS XE 17.x | P0 pin patch/build and topology; P7 qualify each |
| Additional reference coverage | Explicitly resolve Solaris/AIX/ESXi, SQL Server, middleware/web/storage, other network vendors, and any reference-required cloud/Kubernetes support | P0 product lead; unresolved mandatory rows block M2 |
| Benchmark scope | Name publisher, product version, benchmark revision, L1/L2 or other profile, automated/manual recommendations, and accepted tailoring | P0 target manifest; P3 ingestion; P7 qualification |
| Framework scope | Versioned CIS-related mappings, NIST SP 800-53, PCI DSS, ISO 27001; add SOX/HIPAA/COBIT/custom mappings where the reference requires them | P0 compliance/content lead; P5 reporting |
| Identity and integrations | Real OIDC, HashiCorp Vault, ServiceNow/Jira, one CMDB, one SIEM, SMTP; SAML/LDAP/ARCON PAM/CyberArk only become claimed support after requirements and qualification | P0 contract list; P6 live qualification |
| Deployment model | One organization per installation initially; tenant-related columns do not constitute multitenancy | P0 architecture decision; P1 enforce scope; multitenant reference need adds mandatory isolation work |
| Collector architecture | Agentless SSH/WinRM/SQL/device collectors are primary; outbound agents remain an optional, independently qualified path | P0; no agent required merely to claim parity |
| Infrastructure | PostgreSQL-backed durable work queue first; add another broker only for a demonstrated requirement | P0; prove lease/retry behavior in P2/P4/P8 |
| Workload targets | Start from existing 10,000-asset QA design dataset; freeze hardware, assessment window, retention, concurrency, RPO/RTO and response targets | P0 initial values; P2 measured sizing; P8 qualification |

A platform enum or selectable menu option is not a support claim. Show unsupported/experimental adapters as such. Unknown features cannot be marked matched. Optional AEGIS enhancements, AI suggestions, a visual redesign, and new cloud services are outside the critical path unless reference evidence makes them mandatory.

## 4. Mandatory correctness contracts

### 4.1 Assessment truth and provenance

- Separate the immutable assessment outcome (`pass`, `fail`, `error`, `not_applicable`, `skipped`) from derived current posture (`unassessed`, `manual_pending`, `stale`, or a current outcome), finding workflow, and exception state. Adapt existing enums through migrations; do not overload `closed` as proof of compliance.
- Every assessment identifies organization, asset, assignment, policy version, control version, collector version/identity, run/attempt, collection and ingestion times, expected/actual values, evidence hash, and provenance (`live`, `fixture`, `simulation`, or approved manual evidence).
- Provenance is established by authenticated execution context, not an untrusted request field. Demo data cannot enter production metrics, evidence exports, or remediation transitions.
- Resolve controls only inside the exact assigned immutable version. Unknown controls, spoofed asset identity, draft/unassigned policies, and malformed evidence are rejected or quarantined with explicit reasons.
- Unknown plugins/rules and nonzero collection exits produce unsupported/error states. Missing files, empty output, insufficient privileges, timeouts, and failed authentication never imply pass.
- A newer failed collection invalidates a currently asserted pass; retain the last successful observation as historical evidence, clearly separated. Late/duplicate results cannot overwrite newer posture or close a newer finding. Use server-issued run identity/order plus bounded collection-time validation.
- Freshness is a versioned assignment/control contract. Initial default for automated checks is twice the configured assessment interval (48 hours for a daily schedule); manual evidence defaults to 30 days unless its control requires a shorter period. Store the actual validity period on each assessment snapshot. Age from accepted collection time, never heartbeat or report-generation time. Reject/quarantine collection times more than the configured clock-skew allowance from a trusted run context (initial allowance 120 seconds); agent offline buffering uses a bounded, separately validated collection sequence. No scheduler delay extends validity. At `as_of >= valid_until`, posture becomes stale even without another scan; apply the same rule in current views and historical reports.
- Scanner-worker and agent ingestion use the same transactional evaluation/finding transition service. Tests must exercise the service through both consumers.

### 4.2 Metrics and framework meaning

For the selected scope/as-of time, derive an expected set of asset-control assignments from pinned policy versions. Count each required instance once. Exclude only documented `not_applicable` instances with valid applicability evidence.

- `D = required instances - evidenced not-applicable instances`.
- `Technical compliance = current valid passes / D`.
- `Assessment coverage = (current valid passes + current valid failures) / D`.
- Errors, skipped, unassessed, stale and manual-pending instances remain visible in the denominator; they do not inflate compliance. If `D = 0`, return `null`/"Not assessed", never 100%.
- Approved exceptions are an overlay on failures, reported separately; exception approval or ticket resolution does not alter technical compliance. Risk acceptance can have a separate clearly named metric.
- Framework reports distinguish evaluated technical controls from unimplemented/manual framework requirements. Maintain versioned mappings, rationale, mapping strength, and requirement coverage. A crosswalk percentage is not a certification of an entire regulation.
- Use the same calculation service in dashboard, API, exports, scheduled reports and historical snapshots; apply actor scope consistently before aggregation.

### 4.3 Finding, remediation and exception transitions

- Current verified fail creates/reopens a deduplicated finding; repeated execution updates evidence without duplicate findings or artificial repeat counts from delivery retries.
- A successful command enters `fixed_pending_validation`; a passing authorized reassessment closes the finding. A failed reassessment keeps/reopens it; error, stale, or missing evidence cannot close it.
- A fresh authorized ordinary scan can also close an open/assigned/in-progress/reopened or exception-covered finding when it proves the exact control now passes; a remediation command is not a prerequisite. Retain finding and exception history. A later verified fail reopens a closed finding; an error after closure changes current posture to unknown/error and raises a collection issue, without inventing a new technical failure.
- Exception expiry reevaluates the latest applicable observation: fresh fail exposes/reopens the unresolved risk, fresh pass leaves the resolved finding closed, and stale/error/unassessed state requests verification and shows unknown posture. Expiry alone is never proof that a passing control failed. An exception remains an audit record after the underlying finding resolves, but no longer suppresses unrelated/new-version risk.
- Manual validation is permitted only for explicitly manual controls with independently reviewed evidence. It must not bypass automated control checks.
- Exception approval requires separate authorized requester/approver identities, a bounded scope/version, rationale, risk owner, compensating controls and expiry. Define behavior for multiple approval stages, revocation, renewal and policy changes.
- Drift notification queues assessment; it is not itself proof of noncompliance and must not silently invalidate an active approved exception. Materially changed risk follows the configured review policy.
- Remote writes occur in durable jobs, not the HTTP request handler. Pin approved target set, policy/control, exact script hash, impact assessment and maintenance window. Any material change invalidates approval.
- Persist intent before dispatch. After a worker crash or ambiguous timeout, reconcile target state before retrying a write. Do not promise exactly-once remote side effects. Capture previous state; an inverse command is not automatically a valid rollback.

## 5. Execution phases and work packages

Each package has one accountable lead; contributors may overlap only with explicit file boundaries. A package completes with implementation, migration/API changes where needed, user-visible behavior, tests, and evidence. A passing unit test alone cannot close a live capability.

### P0 — Freeze scope, contracts, and reproducible development

Dependencies: none. Lead: product/technical lead with QA.

1. P0.1 Inventory current capabilities against [requirements.md](requirements.md); record reference claims as verified, unknown, partial, unsupported, or not required with rationale. Record exact versioned support and benchmark manifests and owners.
2. P0.2 Adopt section 4 contracts; document schema/API compatibility changes, canonical UI, deployment topology and the reference evidence register. Resolve any required features missing from the original requirements.
3. P0.3 Make CI discoverable from root `.github/workflows/`; set backend/frontend working directories, fail-fast migrations, isolated test storage, and deterministic dependency installation. Record current baseline failures instead of hiding them.
4. P0.4 Provision a disposable real-host lab and build images; establish independent expected-result manifests, snapshots and restoration scripts. Pin identifiers, timeouts and resource budgets.

Exit: scope and decisions are recorded, baseline reproduces, CI actually triggers, and blocking regressions have failing tests. Vendor access may remain pending with an owner and M2 explicitly blocked.

### P1 — Repair truth, shared state transitions, and trust boundaries

Dependencies: P0. Lead: backend/data lead.

1. P1.1 Introduce provenance/current-assessment projections, strict result validation, ordering and the shared finding reducer. Repair both false closure and false pass paths. Add regression tests for each reproduced defect.
2. P1.2 Replace finding-derived compliance with section 4 calculations; remove generated history/velocity and hardcoded endpoint evidence. UI/API report unavailable/unknown until real measurements exist. Remove network-error fallback into seeded API data or demo login. Simulation cannot mutate live state; remove misleading certification/vendor-origin labels from affected screens.
3. P1.3 Authenticate and scope agent/drift ingestion; bind enrollment to assets and assigned controls, revoke credentials, reject replay/oversized payloads and cross-scope requests. Agent identities have ingestion-only permissions, never administrator roles. Remove JWT/encryption-key reuse as enrollment credentials. Enforce server-side authorization on aggregates, reports, bulk actions and evidence downloads. Disable demo impersonation, lab IdP, shared enrollment secrets and unsafe defaults outside explicit demo mode.
4. P1.4 Add forward migrations and API compatibility handling. Mark legacy unproven/simulated results unverified; preserve originals for audit. Introduce a canonical transactional audit writer for shared state transitions, with ordered concurrency and payload hashing; P5 completes verification/retention/reporting. Do not invent history, rehash away provenance, or execute remote remediation during migration.

Exit: AT-01 through AT-08 and AT-31 pass for the P1 subcases on a real database; AT-06A covers ingestion and AT-06B cancellation/fencing completes in P2. No known false pass/false closure remains. Historic reports remain distinguishable from requalified data.

### P2 — Qualify collection and scan orchestration

Dependencies: P1; P0 lab. Lead: collector/platform lead.

1. P2.1 Publish a collector contract: supported rule catalog, applicability, typed values/comparators, evidence, required privileges, output/timeout limits, transient/permanent errors and version identity. Reject unknown rules rather than falling back to fixtures.
2. P2.2 Repair/export the reusable SSH transport; verify host keys, privilege boundaries and command exit status. Implement validated WinRM/PowerShell transport with certificate validation and secure authentication. Evaluate effective settings rather than brittle file defaults. Provide real agent probes only if the agent path remains advertised.
3. P2.3 Connect scans to exact published assignments. Implement job leases, fencing tokens, heartbeats, retry/backoff, per-target concurrency, cancellation, partial-batch results, zone routing and stale-job recovery. Use short DB transactions around claim/commit, abortable remote I/O and idempotent results. Establish the transactional outbox/inbox foundation and test durable enqueue/replay locally; P4/P5 use it and P6 qualifies provider delivery. Reuse the durable execution contract for remediation/report/integration workers; do not assume the currently unused queue abstraction supplies it. A cancellation must not produce new target work or false completion.
4. P2.4 Establish live compliant/noncompliant/error fixtures on Linux and Windows with independent verification. Scheduler tests cover restart, missed runs, overlapping windows, timezone/DST and concurrent scheduler instances.

Exit: AT-06B and AT-09 through AT-13 pass for M1 hosts, plus durable local outbox/inbox enqueue/replay assertions from AT-36. Collection errors never masquerade as compliance failures or successes. Expanded collector qualification continues in P7.

### P3 — Complete assets, policies, control contracts and risk workflow

Dependencies: P1; final qualification consumes P2 collectors. Lead: backend/content lead, UI contributor.

1. P3.1 Validate manual/API/CSV/XLSX onboarding, normalization/deduplication, ownership/fallback, lifecycle, group preview and membership, policy assignment and stale/decommissioned asset handling. Preserve history after decommissioning.
2. P3.2 Implement immutable policy/control releases and a version-aware benchmark importer. Same digest import is idempotent; changed content creates a draft/new version. Validate every rule and expected-value schema before publishing. Record upstream content provenance and redistribution permissions before bundling it.
3. P3.3 Support reusable controls, parameter overrides, typed comparisons, applicability, custom/manual controls, explicit policy conflict resolution, version promotion and regression assessment. Changes create a new version and do not reinterpret old evidence.
4. P3.4 Validate deduplication keys, risk formula/version/explanation, owner assignment, comments/attachments, status transitions, SLA calendar and escalation. Build the necessary configuration/workflow screens in the canonical UI, backed by the real API.

Exit: AT-14 through AT-18 pass; every M1 baseline can be created, assigned and run without SQL edits; imports cannot mutate published content.

### P4 — Deliver governed remediation and exception lifecycle

Dependencies: P2 and P3. Lead: remediation/workflow lead.

1. P4.1 Create durable remediation run/attempt records with narrow execute permission, approval stages, target/version/script snapshots, preconditions, impact/restart notices, concurrency and maintenance windows. Artifact generation and execution are separate capabilities.
2. P4.2 Execute qualified Linux shell and Windows PowerShell actions; implement Ansible execution only if advertised as executable support. Dry-run previews make no target or finding changes and distinguish static preview from actual read-only preflight checks.
3. P4.3 Capture previous settings, verify syntax, protect access, stop unsafe bulk execution, record partial outcomes, reconcile ambiguous writes, and run rollback where supported. Automatically schedule independent revalidation; never close from command exit alone.
4. P4.4 Complete configurable approval/assignment sequences, exception request/reject/approve/revoke/renew/expire, independent approvers, notification and race handling. Persist workflow version per request.

Exit: AT-19 through AT-25 and AT-44 pass. M1 demo runs in the packaged canonical UI on real Linux and Windows, including failure paths. M1 does not imply full benchmark coverage.

### P5 — Implement measured drift, reproducible reports and audit evidence

Dependencies: P1/P3; P4 needed for complete lifecycle reporting. Lead: reporting/data lead.

1. P5.1 Persist comparable time-series observations and baseline snapshots; distinguish policy changes from host changes. Use measured deltas and elapsed time for velocity; show gaps and insufficient history explicitly.
2. P5.2 Repair drift ingestion against the actual schema, authenticate sources, correlate asset/control/version and deduplicate/debounce events. Queue reassessments for every affected assignment, preserve exception semantics and measure ingestion-to-confirmation latency. Qualify scheduled-only detection separately from event-driven detection.
3. P5.3 Deliver dashboard, risk, exception, executive and audit reports with filters, coverage, unknown/stale/error breakdowns, framework mappings, as-of timestamps and evidence links. Support advertised PDF/CSV/XLSX/JSON outputs and scheduled delivery through the integration outbox.
4. P5.4 Persist report manifests and artifact hashes, actor scope, formula/content versions and generation status. Make evidence retention/archival, tamper detection, audit concurrency and external anchoring verifiable; a database hash chain alone is not absolute immutability.

Exit: AT-26 through AT-30 pass for local generation/integrity; AT-29A covers snapshot generation and AT-29B actual provider delivery completes in P6. Dashboards and exports reconcile exactly for the same scope and snapshot. No fabricated time series remains.

### P6 — Qualify enterprise identity and integrations

Dependencies: P1/P3; P4 for ticket closure semantics; P5 for scheduled evidence delivery. Lead: integration/security lead.

1. P6.1 Replace the lab IdP with genuine federation: issuer/audience/signature, state/nonce/PKCE, exact group mapping, lifecycle/provisioning, session expiry/revocation, privilege MFA and emergency local access. Add SAML/LDAP only for a frozen requirement; qualify each independently.
2. P6.2 Validate vault checkout/rotation/revocation and dynamic credential lease lifecycle, CMDB field ownership and reconciliation, ticket correlation and status sync, SIEM delivery, and SMTP notifications. Separate adapter availability from live qualification.
3. P6.3 Extend and qualify the P2 transactional outbox/inbox for actual providers with idempotency, authenticated inbound events, bounded retries, dead-letter visibility and operator replay. External ticket resolution requests validation; it does not close an unverified finding.
4. P6.4 Provide admin configuration, health diagnostics and recovery UI/API. Make missing configuration explicit rather than silently switching to lab adapters.

Exit: AT-29B and AT-32 through AT-36 pass against configured integration sandboxes. Each reference-required provider has its own evidence; a HashiCorp integration does not prove ARCON PAM or CyberArk support.

### P7 — Complete and qualify technology/benchmark breadth

Dependencies: P2/P3; remediation rows also require P4. Lead: benchmark/content lead with platform SMEs.

1. P7.1 Produce a coverage manifest for every frozen platform/build/benchmark/profile combination. Account for every recommendation as automated, manual, evidenced not applicable or unsupported. Mandatory unsupported entries block that support claim.
2. P7.2 Repair/extend PostgreSQL, MySQL, Oracle and Cisco collectors and qualify the frozen Windows/Linux versions. Add any other reference-required technologies rather than considering an enum value adequate support.
3. P7.3 Implement complete selected benchmark revisions using qualified content sources. Validate positive, negative, missing/ambiguous and privilege-error behavior, service variants, config precedence and framework mappings. Validate each advertised remediation independently.
4. P7.4 Establish content version updates, compatibility tests, deprecation, supply-chain verification and drift between benchmark revisions. Requalify affected controls after collector/content changes.

Exit: AT-37 and AT-38 pass for every advertised combination. All manual recommendations have usable evidence/review workflows. No blanket "full CIS" claim from sample controls.

### P8 — Qualify packaging, recovery and workload operation

Dependencies: P1-P7; packaging and recovery harness can begin after P0. Lead: platform/SRE lead.

1. P8.1 Ship the canonical frontend with the tested API/workers, consistent API proxy/base URLs, health/readiness checks, secure non-demo defaults, persistent evidence storage and integration worker configuration. Reconcile `DATABASE_URL`, `APP_ENV`, upstream service DNS and complete migration lists across supported templates. Separate required reference data from optional demo seeding. Document clean install, upgrade and rollback.
2. P8.2 Test every migration from a blank database and a representative existing database. Introduce expand/backfill/validate/contract changes; rehearse backup/restore and compatible rollback without deleting evidence. Persist artifact/secret-key requirements in recovery procedures.
3. P8.3 Qualify selected topology under load and worker/API/database failures. Verify single scheduler ownership, leases, durable reports/outbox, no duplicate remote writes, and storage shared correctly across replicas. Qualify database failover only if included in the deployment claim.
4. P8.4 Complete threat review and targeted security testing, redaction, permission checks, audit integrity, dependency remediation, service identities, retention and operator alerts. Establish observable delivery/error/latency/queue metrics and recovery runbooks.

Exit: AT-39 through AT-43 pass at the declared hardware/dataset targets. High-availability claims require actual recovery evidence, not only replica manifests.

### P9 — Reference comparison, user acceptance and release

Dependencies: P0-P7 for functional qualification; P8 for production qualification. Lead: QA/product lead.

1. P9.1 Execute the frozen reference scenarios on equivalent test assets with ARCON and AEGIS where access exists. Compare outcomes, evidence, role behavior, coverage, configurable workflows and timing. Investigate discrepancies against independent host truth; do not blindly copy a vendor result.
2. P9.2 Run role-based user acceptance in the packaged console: administrator, asset owner, approver, auditor and operator. Repeat critical scenarios after upgrade and failure recovery. Close every mandatory requirement with evidence.
3. P9.3 Publish release capability matrix, exact supported versions, benchmark coverage, limitations, runbooks and measured targets. Replace unsupported clone/production claims throughout the existing documentation.
4. P9.4 Run an authorized bounded pilot, observe at least the acceptance period in acceptance.md, resolve blocking defects, rehearse recovery, and release only when the applicable milestone gate passes.

Functional exit (M2): AT-44 and AT-45 plus all M2-mandatory tests pass, with no skipped required integration/target cases. Operational exit (M3): P8 and AT-46 also pass; the production pilot is not a prerequisite for reporting the distinct M2 functional result.

## 6. Dependency and delivery strategy

Critical path: `P0 -> P1 -> P2/P3 -> P4 -> M1 -> P5/P6/P7 -> P9 functional -> M2 -> P8/P9 operational -> M3`.

P8 harness work can proceed early; its final qualification consumes the complete release candidate. After shared state/API contracts stabilize in P1, collector work (P2), asset/policy UI/content work (P3), integration harness work (P6) and packaging (P8) can progress in parallel. Final gates still follow the dependencies above. Assign one owner to shared API/state/schema files; use service modules to avoid overlapping edits to the monolithic app/store files.

Do not commit to the old 40-sprint calendar. Estimate work packages after P0 inventory and P2 live feasibility. Track engineering effort separately from lab/vendor-access waiting time; content coverage and additional platforms materially affect duration. Re-estimate at M1 using measured throughput per qualified control/platform. Never declare completion to meet a date by dropping unresolved mandatory rows.

Each work package should be an independently reviewable change with a linked requirement, a regression test where appropriate, migration/recovery notes, and updated evidence. Functional UI changes follow existing design conventions and include loading, empty, permission, stale/error, partial success and retry states. Maintain keyboard access and clear destructive-action consequences; no new visual redesign is needed.

## 7. File ownership and architecture boundaries

| Responsibility | Existing primary locations | Intended boundary |
|---|---|---|
| Assessment contracts and persistence | `packages/shared-enums/`, `apps/api-server/src/store.js`, `scans.js`, `agent.js`, migrations | One shared ingestion/projection/state-transition service; DB invariants |
| Collection and orchestration | `packages/scanner-plugins/`, `apps/scanner-worker/`, `packages/queue/`, `apps/endpoint-agent/` | Versioned collector contract; scoped credentials; durable runs |
| Remediation | `packages/scanner-plugins/remediation.js`, API routes, new worker/service as needed | Persistent approval/execution/revalidation workflow; no long remote writes in HTTP handlers |
| Policy/content | `packages/benchmark-engine/`, `scripts/import-benchmarks.js`, migrations | Immutable content releases and validated manifest |
| Identity/access/integrations | `auth.js`, `rbac.js`, `object-access.js`, `packages/integrations/`, `apps/integration-worker/` | Authentication and object scope enforced before dispatch/aggregation |
| Drift/reporting | `drift.js`, `compliance-frameworks.js`, `audit.js`, `apps/report-worker/` | Shared as-of metrics and evidence manifests |
| User workflows | `frontend/src/services/`, `types/`, `context/`, `components/pages/` | Canonical typed UI using real APIs; migrate unique legacy features |
| Delivery/verification | root `.github/workflows/` to create, deployments, `tests/`, new live/E2E harness | The tested artifact is the shipped artifact |

Avoid inventing a large new service estate. Extract only the boundaries needed for correctness, testing and ownership.

## 8. Data migration and evidence handling

1. Before modifications, inventory tables/enums/triggers and record migration checksums against a copied database. Use an isolated test database; never reset the developer's populated database to run qualification.
2. Add new identity/provenance/assignment/run/approval fields and tables without rewriting published evidence. Include indexes and foreign keys that enforce asset-policy-control consistency and deduplication.
3. Backfill only derivable metadata. Label uncertain source data `legacy_unverified`; refresh through live scans. Keep original report artifacts with their original semantics and attach qualification status separately.
4. Migrate both API and workers compatibly, then validate row counts, referential integrity, sampled evidence hashes, report retrieval, authorization scope and retry behavior. Contract old fields only in a later compatible release.
5. Rehearse failure midway through migration and restoration from backup. If a change is irreversible, use the rehearsed restore/forward-fix procedure; do not claim a nonexistent down migration.

## 9. Completion and maintenance rules

- Every requirement in requirements.md has an owner phase and acceptance tests. Every new mandatory reference requirement receives the same treatment before the scope is frozen.
- A test is passed only with preserved evidence for the release commit, schema/content versions, target/build, mode and configuration. A skipped test is not a pass; unavailable infrastructure remains a visible gate blocker.
- Zero unresolved false-pass/false-close/provenance defects, zero critical/high security defects in the release scope, and 100% pass for mandatory acceptance scenarios. The older "95% tests pass" criterion is superseded for these gates.
- Optional excluded capabilities must be explicit in release notes and disabled or labeled in the product. No aggregate parity percentage without a defined denominator and evidence for every included row.
- Keep this plan separate from implementation status. Move a phase to complete only when its required evidence exists; documentation changes alone complete none of P0-P9.

## 10. Immediate execution queue

1. Establish root CI and isolated DB/lab baseline; capture existing defects as failing regressions.
2. Implement shared assessment truth and finding transitions, including failed-revalidation behavior.
3. Remove synthetic metrics/passes; separate fixtures and live data; block unsafe ingestion and unauthorized execution.
4. Repair SSH/WinRM collection and transport; run positive/negative/error tests on real hosts.
5. Complete immutable policy import and the durable remediation/exception workflow.
6. Demonstrate M1 through the canonical packaged UI, then expand content, integrations and platform qualification.
