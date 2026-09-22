# Acceptance and release qualification

Parent: [Implementation plan](README.md)  
Traceability: [Requirements](requirements.md)  
Status: Planned tests and proposed qualification targets. No new live test results are claimed here.

## 1. Test environments and independence

Maintain separate developer/demo, isolated PR integration, live qualification and pilot environments. Fixtures and mock transports remain useful in unit tests, but cannot qualify live capabilities. Do not reset or reuse a populated developer/production database for test isolation.

The initial live lab contains resettable Ubuntu and Windows Server 2022 VMs, a dedicated PostgreSQL application database, actual API/scanner/report/integration processes, and the canonical packaged frontend. An SSH container does not qualify systemd/auditd/firewall or Windows behavior. Expand the lab for every frozen platform/build/profile and provider. Oracle/network/other proprietary targets require suitable lab access before their capability can be qualified.

Required lab inputs:

- VM snapshots, independent console access and restoration steps for SSH/firewall changes.
- Restricted collector identities and separately authorized remediation identities; trusted SSH host keys, WinRM HTTPS certificates, DNS and synchronized clocks.
- Exact product/build/profile manifests and independent expected observations; qualifying a scanner against its own parser output is insufficient.
- Real selected IdP, vault/PAM, ITSM, CMDB, SIEM and mail sandboxes with scoped accounts, external read-back and controllable outage/rate-limit paths.
- Clean and previous-release databases, representative legacy records, an isolated artifact store and key recovery mechanism.
- Failure injection for killed workers, dropped/late/duplicate messages, interrupted connections, database restarts and report generation during concurrent updates.

Only isolated lab fixtures are deliberately misconfigured. Target changes, external messages and deployments during future implementation use explicitly designated test environments. The planning task itself provisions nothing and contacts no managed hosts.

## 2. Acceptance catalog

Every row expands into executable cases for each required platform/provider. Record precise inputs, expected output, independently observed target state and linked artifact IDs. "Returned a response", "file exists", or "job completed/failed/timed out" is not a sufficient success assertion for a positive test.

| ID | Scenario and required result | Phase |
|---|---|---|
| AT-01 | Truth/provenance: missing file, empty/malformed output, permission error, timeout, unknown rule and nonzero command exit never pass. Server ignores forged `live` flags; fixture, simulation and unverified/spoofed agent data cannot contaminate live posture. Qualified live-agent evidence remains eligible. | P1 |
| AT-02 | Metrics: empty and all-not-applicable scopes return null/not-assessed; required unassessed/error/skipped/stale/manual-pending controls remain visible. Prove denominator and coverage with the fixed oracle below. Advance time to just before/at/after the versioned validity boundary: automatic/manual pass becomes stale without a new scan; UI/API/as-of exports agree. Clock skew, delayed ingestion and scheduler delays cannot extend validity. | P1 |
| AT-03 | Workflow versus compliance: assignment, pending fix, approved exception, false-positive request and external ticket closure cannot turn a failing technical assessment into a pass. Approved exclusions require audited applicability evidence. | P1 |
| AT-04 | Revalidation: fail -> pending validation -> fail stays unresolved/reopens; pending -> error stays unresolved; only a new qualifying pass closes. Ordinary passing scans also resolve open/assigned/in-progress/reopened and exception-covered findings without requiring a remediation job. A later fail reopens; an error after closure changes posture to unknown/error without inventing a failure. Exercise both scanner-worker and agent ingestion with real DB transactions. | P1 |
| AT-05 | Exact binding: reject draft/unassigned/wrong-version controls, unknown/disabled controls, wrong asset/organization and incomplete scope. No fallback to arbitrary policy. Preserve expected values/content versions used at collection. | P1 |
| AT-06 | Ordered ingestion: subcase AT-06A (P1) verifies duplicate run/attempt delivery creates no duplicate result/finding, older pass cannot close newer fail and partial ingestion failure rolls back/resumes safely. AT-06B (P2) verifies late result after cancellation cannot overwrite cancellation, using actual lease/fencing/abort orchestration. | P1/P2 |
| AT-07 | Legacy/demo isolation: simulated remediation causes no live finding/metric change; uncertain historical data is marked unverified; original evidence retained; canonical audit event records every transition and migration action. | P1 |
| AT-08 | Early security: unauthenticated/expired/revoked/spoofed agent cannot ingest or gain admin access; shared/default secrets and demo impersonation fail outside demo. Owner A cannot operate on owner B's resources. No absent organization scope grants access. | P1 |
| AT-09 | Live collector contract: on each qualified platform run known compliant/noncompliant/not-applicable/error cases, verify exact result/value/evidence/identity and effective configuration independently. Test trust failure, least privilege and secret masking. | P2/P7 |
| AT-10 | Agent path, if shipped: actually change Windows/Linux settings; report changes truthfully, no hardcoded probes. Bind to enrollment/assignment; reject replay, revoked keys and spoofed hostnames. Reconnect/restart shows stale periods and idempotent recovery. | P2 |
| AT-11 | Durable execution: kill worker after claim, during collection and before result commit. Expired lease is reclaimed; old worker fenced; underlying I/O aborts on cancellation/timeout; no connection leaks or network-long DB transaction. | P2 |
| AT-12 | Batch control: mixed healthy/unreachable/denied assets produce exact per-job results and completed-with-errors where applicable; retries bounded; target concurrency honored; cancellation prevents future dispatch and remains terminal. | P2 |
| AT-13 | Scheduling: manual/cron runs pin asset membership and versions; timezone/DST/missed-run/restart/overlap cases follow documented policy; two scheduler instances do not duplicate a run. | P2 |
| AT-14 | Inventory: UI/API/CSV/XLSX create/import, normalized duplicates, bad rows, primary/fallback owner, static/dynamic membership and lifecycle changes. Repeat import is deterministic; decommissioning preserves history and cancels/disallows new work. | P3 |
| AT-15 | Policy workflow: create/edit/review/publish/assign/retire through UI; published versions immutable; groups and multiple assignments resolve conflicts explicitly; only eligible targets run. Workflow edits do not silently change in-flight decisions. | P3 |
| AT-16 | Content import: first import succeeds; identical repeat does not mutate/recreate published content; changed digest creates new version. Reject unsupported rule/value schema/applicability. Upgrade preserves original evidence and lineage. | P3 |
| AT-17 | Control authoring: typed equality/numeric/set/string/pattern comparisons, invalid types, parameters, severity, applicability, manual controls, mapping strength and guidance all validate. Unsafe arbitrary command authoring is restricted and audited. | P3 |
| AT-18 | Findings/risk: stable dedupe and version lineage; risk calculation/explanation matches fixed examples; ownership/fallback, comments/attachments, SLA calendar, escalation and status transitions honor permissions and audit. | P3 |
| AT-19 | Approval binding: only authorized remediator dispatches approved target/control/script/window. Self-approval, expired/rejected approval, changed script/target or stale precondition blocks execution, including bulk operations. | P4 |
| AT-20 | Dry run and live fix: dry run changes neither target nor live findings and discloses preview limits. Approved shell/PowerShell action changes exactly the intended setting. Advertised Ansible execution must run a real playbook, not merely generate YAML. | P4 |
| AT-21 | Ambiguous/partial execution: simulate lost response, kill after remote write, duplicate delivery and one failed bulk target. Reconcile target before retry; no repeated dangerous operation; preserve per-target outcome and stop threshold. | P4 |
| AT-22 | Post-fix verification: exit code zero alone cannot close; an independent post-action scan must pass the exact control/version. Unchanged state, failed/error scan, old evidence or unrelated control cannot validate fix. | P4 |
| AT-23 | Rollback: capture original value/config and restore it after eligible failure. Validate services/access afterwards. Irreversible or unqualified rollback is declared before approval, not represented as successful recovery. | P4 |
| AT-24 | Exceptions/manual evidence: required fields, bulk scope, separate authorized approver, configured approval stages, rejection/change request/revocation; manual-control evidence needs independent review. Automated checks cannot be bypassed via manual closure. | P4 |
| AT-25 | Expiry/races: exception expiry/renewal/revocation while a scan, drift event or retry occurs; after restart overdue work is processed once. With current fail, expiry exposes unresolved risk; with current pass the resolved finding stays closed; with stale/error evidence it requests verification, not a fabricated failure. Persist notification intent for later delivery qualification. | P4 |
| AT-26 | Historical drift: controlled sequence of actual changes yields exact time bins and measured velocity. No history means unavailable; late data, gaps and baseline changes are distinguished. Displayed observations reconcile to persisted records. | P5 |
| AT-27 | Change ingestion: authenticated actual source event queues correctly scoped scans for every affected assignment on real schema; duplicates deduplicate, event storms debounce, late events do not overwrite posture. Periodic scan recovers missed events; measure both detection latency components. | P5 |
| AT-28 | Crosswalk/report arithmetic: fixed mixed-state dataset, partial mappings, duplicate mappings, multiple assets/framework versions, scoped filters and exceptions produce independently calculated UI/API/PDF/CSV/XLSX values. No partial crosswalk is labeled certification. | P5 |
| AT-29 | Report semantics/snapshot: subcase AT-29A (P5) verifies appropriate datasets for compliance/risk/audit/exception/executive reports, concurrent changes cannot alter pinned as-of data, artifacts identify input/version/hash and scheduling durably enqueues delivery. AT-29B (P6) verifies actual scheduled provider delivery, retry/idempotency and recipient permissions. | P5/P6 |
| AT-30 | Audit/evidence integrity: edit payload/hash/link, reorder/delete records and corrupt artifact; verification detects each covered tamper case. Concurrent writers maintain canonical order; no worker bypasses writer. Validate scoped search/export, retention and external checkpoint verification. | P5 |
| AT-31 | Honest live console: API outage/401/403/slow response never yields seeded credentials/assets/scores/reports. Show loading/empty/stale/error/partial states; enforce role permissions server-side. Exports reflect actual coverage; no unsupported certification labels. | P1/P9 |
| AT-32 | Federation/session: real selected provider login, MFA, exact group mapping, expiry/revocation/disabled user and break-glass audit. Reject invalid issuer/audience/signature/state/nonce and replay. Qualify SAML/LDAP individually if required. | P6 |
| AT-33 | Vault/PAM: real secret read/dynamic lease, rotation/revoke/expiry mid-run, permitted roles and denial; fail closed on unavailable required vault. Lease cleanup and masked logs/evidence verified. Each advertised provider gets its own run. | P6 |
| AT-34 | CMDB: actual create/update/read-back, field authority/conflict, owner resolution, deleted asset and duplicate/out-of-order sync, import resume and reconciliation; no silent mass decommission from failed/partial feed. | P6 |
| AT-35 | ITSM: actual ticket create/update/read-back with correlation; duplicate callbacks, denied/429/5xx/timeouts, retry/dead-letter/replay. External resolved ticket requests scan; failed scan leaves finding unresolved. | P6 |
| AT-36 | SIEM/mail/outbox: P2 foundation verifies atomic state+event commit, durable local enqueue/replay and deduplication. P6 qualification verifies real downstream receipt/read-back, all required notifications/reports, redaction, scoped recipients, outage recovery and bounded retries. No acknowledged event disappears silently. | P2/P6 |
| AT-37 | Benchmark completeness: manifest reconciles every recommendation in each selected revision/profile. Every automated control has independently known pass/fail/error/applicability evidence; manual controls have review paths; no unsupported mandatory recommendation is hidden. | P7 |
| AT-38 | Compatibility/update: exact platform builds, config precedence and service variants; collector/content version upgrade, rollback and regression. Qualify each advertised remediation and flag advisory-only cases explicitly. | P7 |
| AT-39 | Packaging/CI: root workflow triggers and uses correct paths; fresh install ships canonical UI and all required workers; deep-link refresh and API proxy work; invalid production config fails clearly. Verify declared Compose/Kubernetes topology separately. | P0/P8 |
| AT-40 | Upgrade/migration: blank and supported prior-schema installs apply all migrations once; midway failure resumes/restores safely. Row counts, immutable evidence hashes, scope, old report access and API/worker compatibility survive upgrade. No remote action triggered by backfill. | P8 |
| AT-41 | Recovery: kill scanner/remediator/report/integration workers, restart API/DB and restore backup into a clean stack for every production topology. Add replica-loss/failover cases for each advertised HA topology. Acknowledged work accounted for; leases/fencing hold; reports/evidence decrypt and verify; meet frozen RPO/RTO. | P8 |
| AT-42 | Capacity/soak: run declared dataset, transport mix and user concurrency; measure P95/P99, scan window, queue age, target overhead, memory and storage. Perform 24h soak and 2x burst; distinguish synthetic metadata from real transport results. | P8 |
| AT-43 | Security qualification: object/organization scope on direct/list/bulk/aggregate/export/worker routes; injection, XSS, path/file handling, attachment access, CSRF where applicable, credential leakage and dependency findings. Zero unresolved critical/high findings in scope. | P8 |
| AT-44 | Packaged role lifecycle: administrator onboards/assigns, owner reviews, independent approver authorizes, real fix/rescan closes, auditor verifies evidence. Repeat on Linux and Windows, plus rejected fix, failed fix, exception and expiry. No manual SQL or direct worker invocation substitutes for product behavior. | P4/P9 |
| AT-45 | Reference/UAT: run each frozen required capability against reference ARCON evidence/deployment and independent target truth; reconcile discrepancies. All personas complete required tasks; unresolved mandatory scope/capability rows block parity claim. | P9 |
| AT-46 | Bounded pilot: chosen asset group operates through scheduled assessments, expiry, notifications, report delivery, restart and recovery; operators accept runbooks, defects resolved and release matrix accurately limits support. | P9 |

## 3. Fixed calculation oracle

Use this dataset as one regression fixture, not as a substitute for broader metric tests:

| Required asset-control instances | Count |
|---|---:|
| Current independently verified pass | 4 |
| Current verified fail | 2 |
| Collection error | 1 |
| Unassessed | 1 |
| Stale previous pass | 1 |
| Evidenced not applicable | 1 |
| Total | 10 |

Denominator = 9. Technical compliance = 4/9 (44.44% before display rounding). Assessment coverage = 6/9 (66.67%). One of the two failures may have an approved exception: neither percentage changes; accepted-risk count becomes one. Changing a failure to `fixed_pending_validation` does not improve compliance. New passing assessment updates the corresponding instance exactly once. Applying an actor scope recomputes both numerator and denominator within that scope.

Also test empty scope, entirely not-applicable scope, zero mapped requirements, duplicate crosswalks, unresolved applicability, manual pending/reviewed evidence, current collection error after a pass, multiple policy versions and conflicting assignments. Store sufficient precision; display rounding must not change persisted results or hide failures.

## 4. Proposed operational targets to freeze in P0

These are AEGIS engineering targets, not statements about ARCON performance. Freeze workload/hardware and values before qualification; changes need rationale and reruns. No benchmark number applies without its dataset and topology.

| Measure | Initial qualification target |
|---|---|
| Metadata workload | 10,000 assets, 100 users, 20 roles/groups, 50 policies, 5,000 control definitions, 1,000,000 scan results, 100,000 findings and 5,000 exceptions, based on existing QA plan |
| Interactive load | 25 concurrent active users as initial lab assumption; P95 interactive API <=2s, dashboard browser load <=5s, filtered findings <=3s, 90-day audit search <=10s |
| Reports | Standard report <=2min with exact report scope/row count/format frozen; larger exports asynchronous with progress and cancellation |
| Scan workload | Freeze reachable target count A, controls per target C, transport/latency mix, worker sizing, per-target concurrency and window W in P0/P2; default pilot interval 24h. >=99% supported reachable jobs complete within W; 100% attempted jobs have an explicit outcome |
| Core live lab | Every expected control on both M1 hosts reaches the exact expected result; failures/timeouts are not acceptable alternatives to successful positive-case collection |
| Worker recovery | Reclaim abandoned work within two configured lease periods; fence stale workers and reconcile any remote side effects before write retry |
| Drift | Event ingestion-to-queued-assessment <=10s at frozen load; initial ingestion-to-validated-finding target <=120s for reachable pilot hosts. Separately measure source change-to-ingestion. Scheduled detection bound = interval + maximum scan completion delay |
| Soak/burst | 24h at declared steady workload with bounded memory/queue; 2x input burst for 15min with backlog returning to baseline within 30min after burst, subject to frozen capacity |
| Backup/recovery | Initial RPO <=24h and RTO <=4h for the first production topology; tighter deployment requirements override before release. Include database, report/evidence store and required keys/configuration |
| Pilot | At least seven consecutive days and three full scheduled assessment cycles on the bounded group; include at least one controlled exception expiry and one recovery exercise |
| Availability | Instrument 99.5% monthly objective; short qualification/pilot does not demonstrate a month of uptime |

Do not force 10,000 real machines into a development lab to pretend scale has been proved. Load-test metadata separately, measure real collector throughput/target impact on representative hosts, publish extrapolation as an estimate, and qualify deployment-scale scanning before making that claim.

## 5. Execution layers and automation

1. PR checks: deterministic control parser/contract/reducer tests, schema/API tests against disposable PostgreSQL, frontend type/build/component tests and a small browser smoke. Red regressions for confirmed defects precede fixes.
2. Live qualification: scheduled or explicitly triggered Linux/Windows/database/network and provider suites with real connections, independent target-state checks and restoration. Skips are reported as blocked coverage.
3. Release candidate: shipped container/browser suite, full required live tests, fresh install and upgrade, failure injection, artifact inspection, security review and capacity/restore evidence.
4. Reference/pilot: actual differential scenarios and user workflows; record human/manual evidence where automation is unsuitable. Repeat impacted gates after fixes.

Use time-controlled tests for expiry/SLA/scheduler semantics and concurrent tests for leases, audit writes and ingestion. Deliberately fail network calls and downstream providers. Avoid tests that merely assert object shape, mocked SQL calls, output-file existence or presence of an exported function.

Existing tests remain valuable as a baseline but require stronger assertions: the opt-in live scan tests accept failed/timeout outcomes; the endpoint test checks shape; some integration tests call workers directly; report tests often check only file existence. Replace these shortcuts in qualification paths without discarding useful isolated parser tests.

## 6. Release evidence package

For every acceptance execution retain:

```text
test_id / requirement_ids / milestone:
release_commit / image_digests / schema_version:
control_content_digest / collector_version:
environment_and_mode / exact_target_build / provider_version:
hardware_and_workload / configuration_digest:
start_end_time / clock_sync_status:
preconditions / expected_result / independently_observed_result:
asset_assignment_job_attempt_finding_action_validation_report_ids:
API_trace / browser_trace / target_before_after / audit_records:
artifact_hashes_and_locations / redaction_check:
status: pass | fail | blocked | not-required
defect_links / limitations / reviewer:
```

Store qualification artifacts outside ordinary mutable application tables, with hashes, retention and restricted access. Redact credentials and sensitive lab identifiers. Use the same commit/content version for a gate; after changes, rerun affected suites and the critical lifecycle smoke, not unrelated tests without cause.

## 7. Milestone gates

| Gate | Mandatory evidence | Explicit blockers |
|---|---|---|
| M1 working core | AT-01..25, AT-31, AT-44 for the declared Linux/Windows core subset; CI/lab smoke from AT-39. Agent AT-10 required only if agent remains shipped/advertised. | Any false pass/closure, simulated live result, unauthorized operation, missing live remediation/revalidation, inaccessible required workflow |
| M2 scoped functional parity | Every applicable AT-01..38, AT-44 and AT-45; all mandatory reference rows and platform/profile/provider combinations; M1 retained | Unknown mandatory requirements, unavailable reference evidence, skipped required live/provider tests, incomplete selected benchmark, unsupported required workflow |
| M3 production qualification | M2 plus AT-39..43 and AT-46 against the released topology, upgrade path and workload | Recovery/migration/data loss issues, critical/high security defects, failed workload targets, incomplete operational handover |

100% of mandatory cases must pass. Zero unresolved correctness defects that falsely represent compliance, closure, scope or provenance. A waived optional requirement changes the published support scope; it does not count as a pass. Historical 95% aggregate pass rates or badges cannot satisfy these gates.

Product/technical lead owns scope; QA lead owns evidence; security/content owners review assessment meaning and access controls; operations owner accepts recovery/runbooks. These are future project acceptance responsibilities, not additional approval requests for writing this plan.
