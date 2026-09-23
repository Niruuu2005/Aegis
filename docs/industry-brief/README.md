# AEGIS and ARCON SCM

## Industry briefing and parity roadmap

**Prepared:** 23 September 2026  
**Audience:** security leaders, infrastructure owners, auditors, architects, and engineering reviewers  
**Purpose:** explain what AEGIS is today, how it compares with the publicly documented ARCON SCM capability model, and what evidence is still required before making a stronger parity claim.

> **Positioning statement**
>
> AEGIS is an independently engineered Security Configuration Management platform modeled on publicly documented enterprise SCM capabilities. It has a working and test-covered core assessment lifecycle, but it is **not an ARCON SCM clone** and has not yet demonstrated ARCON-equivalent functional scope or production qualification.

## 1. Executive summary

ARCON SCM is a commercial product. AEGIS is an open implementation in this repository. The comparison is therefore a **capability and evidence comparison**, not a source-code, architecture, certification, scale, or commercial-support comparison.

The two products are conceptually similar in the SCM loop:

```text
Inventory -> baseline/policy -> collect -> evaluate -> evidence/findings
          -> remediate or exception -> independent reassessment -> report/audit
```

AEGIS currently demonstrates selected parts of that loop in a PostgreSQL-backed Node.js platform with a web console and asynchronous workers. Its strongest verified area is assessment-integrity hardening: exact policy/control binding, explicit simulation handling, finding revalidation transitions, tenant-aware object access, and not-assessed compliance semantics.

It does **not** yet have the evidence required to claim:

- complete ARCON feature coverage;
- complete benchmark/platform/provider coverage;
- production-grade collector and remediation behavior across all advertised targets;
- durable job lease, fencing, cancellation, and recovery semantics;
- operational parity for HA, upgrades, backup/restore, migration, and scale;
- equivalent commercial integrations, certifications, support, or SLAs.

## 2. What can and cannot be said

| Claim | Status | Why |
|---|---:|---|
| AEGIS is an SCM platform | **Yes** | The repository contains inventory, policy, scan, evidence, finding, exception, remediation, reporting, audit, and worker components. |
| AEGIS has a working core lifecycle | **Partly** | The lifecycle is implemented and backend-tested; live platform qualification is still incomplete. |
| AEGIS has selected functional parity with public ARCON SCM capability categories | **Yes, scoped** | Similar workflow categories exist, but each claimed row must have its own evidence and support scope. |
| AEGIS is a functional clone of ARCON SCM | **No** | No complete reference matrix, live qualification, or vendor-confirmed architecture equivalence exists. |
| AEGIS is source/architecture equivalent to ARCON SCM | **No evidence** | ARCON proprietary source and internal architecture are not available for comparison. |
| AEGIS is production-qualified at ARCON level | **No** | M3 deployment, recovery, workload, upgrade, migration, and operational gates are not complete. |

## 3. Architecture comparison

The diagrams intentionally use different labels:

1. [AEGIS current architecture](./aegis-architecture.svg) is derived from this repository.
2. [ARCON SCM public reference view](./arcon-public-reference.svg) is a **capability-oriented reference model**, not a vendor-confirmed internal architecture. It shows only components that can reasonably be inferred from public product material and normal SCM operating patterns.
3. [Lifecycle and evidence boundary](./lifecycle-comparison.svg) shows where AEGIS has evidence today and where qualification is still required.

### 3.1 AEGIS current architecture

AEGIS is a container-friendly application with a central API, PostgreSQL persistence, background workers, scanner/remediation plugins, and integration adapters. The default repository workflow uses fixture mode; live collection is opt-in and lab-oriented.

![AEGIS current architecture](./aegis-architecture.svg)

Important implementation facts:

- API: `backend/scm-platform/apps/api-server`
- Scanner worker: `backend/scm-platform/apps/scanner-worker`
- Report worker: `backend/scm-platform/apps/report-worker`
- Integration worker: `backend/scm-platform/apps/integration-worker`
- Persistence: PostgreSQL migrations and application tables
- Collectors: fixture, SSH/Linux, and WinRM/Windows paths
- Integrations: adapter-based lab implementations for identity, vault, CMDB, SIEM, tickets, and notifications
- Deployment: Docker Compose and Kubernetes-oriented manifests
- Current default: fixture scanning unless live mode is explicitly configured

### 3.2 ARCON SCM public reference view

Public ARCON material describes enterprise security/compliance management capabilities such as policy/baseline assessment, infrastructure coverage, remediation, reporting, and integrations. It does not publish enough information to assert the exact internal service decomposition, database technology, worker topology, queue implementation, or HA mechanism.

![ARCON SCM public reference architecture](./arcon-public-reference.svg)

The diagram is suitable for a presentation only when its caption remains visible:

> “Capability-oriented reference view based on publicly documented ARCON SCM materials; not an official ARCON architecture diagram and not evidence of proprietary internals.”

## 4. Capability comparison

| Capability area | AEGIS today | Public ARCON reference | Evidence gap to close |
|---|---|---|---|
| Asset inventory and scope | Implemented data model and APIs; lifecycle and import qualification incomplete | Enterprise inventory/configuration management is a core product category | Prove deterministic import, deduplication, ownership, lifecycle, dynamic groups, and decommission behavior. |
| Policy and benchmark content | Versioned policies/controls and seeded benchmark material; coverage is limited and requires content validation | Broad baseline, policy, and compliance content is publicly described | Freeze the supported platform/profile matrix; validate content digests, applicability, lineage, and immutable publication. |
| Assessment | Fixture path is strongest; live Linux/Windows paths exist but are lab-scoped | Continuous/automated assessment is a core SCM expectation | Independently verify compliant, noncompliant, not-applicable, error, timeout, and permission cases on every claimed platform. |
| Evidence and provenance | Evidence/result/finding records exist; provenance and freshness model is still being completed | Enterprise audit evidence and reporting are expected | Prove collector identity, command/file provenance, timestamps, hashes, retention, stale boundaries, and tamper detection. |
| Findings and risk | Finding lifecycle, severity, dedupe, exceptions, and revalidation logic exist | Risk and compliance findings are expected | Prove stable lineage, risk formula, SLA calendar, ownership, escalation, and error/unknown semantics. |
| Remediation | Script/playbook generation and explicit simulation/live distinction exist | Automated remediation is publicly associated with SCM | Qualify approval binding, target fencing, rollback, Windows/Linux execution, Ansible, dry-run truthfulness, and failure handling. |
| Drift | Drift routes and UI concepts exist; historical/velocity truthfulness remains incomplete | Continuous posture/drift monitoring is expected | Replace simulated history with measured observations and prove independent baseline diffs. |
| Exceptions | SoD and expiry/revoke flows exist | Risk acceptance/exception workflows are expected | Prove applicability evidence, compensating controls, non-pass semantics, expiry, and audit completeness. |
| Framework/reporting | Framework matrix and reporting paths exist; denominator/freshness semantics are being hardened | Compliance reporting is a core product category | Prove fixed-oracle metrics, coverage, as-of exports, report signing, and auditor read-back. |
| Integrations | Adapter interfaces and lab/mock providers exist | Commercial SCM products commonly integrate with enterprise systems | Qualify real IdP, vault/PAM, ITSM, CMDB, SIEM, email, outage, retry, and read-back behavior. |
| Security/tenancy | RBAC, MFA options, tenant foundation, and object checks exist | Enterprise access control is expected | Complete domain-wide tenant boundaries, agent enrollment/replay protection, secret handling, and independent security testing. |
| Operations | Compose/Kubernetes assets, workers, health/metrics, and backup artifacts exist | Commercial deployment and operations are expected | Prove HA, queue durability, lease/fencing, recovery, upgrade, migration, restore, scale, and operational runbooks. |

## 5. What AEGIS needs to reach a defensible “ARCON-level” scope

“ARCON-level” is not a single technical switch. It is a qualification result over a frozen support matrix. The recommended path is:

### Phase 0 — Freeze the comparison scope

Create a signed reference matrix containing:

- ARCON edition/version and public documentation revision;
- required operating systems, databases, network devices, middleware, cloud/Kubernetes targets;
- benchmark publishers, benchmark versions, profiles, and tailoring rules;
- required identity, vault/PAM, CMDB, ITSM, SIEM, mail, and reporting integrations;
- deployment topology, HA, backup/restore, upgrade, and scale expectations;
- mandatory workflows and negative cases.

Without this matrix, “parity” is not measurable.

### Phase 1 — Make assessment truth unambiguous

Complete AT-01 through AT-08 in the [acceptance catalog](../plans/arcon-functional-parity/acceptance.md):

- no fixture, simulated, forged, stale, malformed, or unverified evidence may become live compliance;
- empty, unknown, error, skipped, manual, and stale controls must remain visible;
- workflow state, ticket closure, exception approval, and remediation success must not equal technical compliance;
- only a new qualifying pass may close a failing finding;
- policy, control, asset, organization, and content-version bindings must be exact;
- ingestion must be ordered, idempotent, and replay-safe;
- authorization and tenant boundaries must be enforced across all domains.

### Phase 2 — Qualify real collectors and remediation

For every declared platform/profile:

1. run known-good and known-bad independent target states;
2. verify exact values, command/file evidence, identity, timestamp, and expected configuration;
3. test denied access, timeout, malformed output, collector failure, and clock skew;
4. separate scan identity from remediation identity;
5. require approval binding to target, control, script digest, and maintenance window;
6. verify live changes independently, then re-assess;
7. prove rollback or safe failure.

### Phase 3 — Complete enterprise lifecycle capabilities

Finish inventory, policy authoring, content import, framework crosswalks, findings/risk, exception governance, reporting, and integrations. Every feature must have positive and negative acceptance cases, not merely an API route or UI screen.

### Phase 4 — Prove durable operations

Qualify:

- job leases, worker fencing, cancellation, retry/backoff, and duplicate delivery;
- scheduler restart, timezone/DST, overlap, and pinned membership/version behavior;
- database restart, worker kill, connection loss, report concurrency, and artifact recovery;
- backup/restore, clean install, upgrade from previous release, and migration safety;
- workload targets for the declared asset count and concurrency;
- security review, penetration testing, secrets rotation, and incident runbooks.

### Phase 5 — Publish a constrained parity claim

Publish a support statement that names:

- exact release and commit/content versions;
- qualified platform/profile/provider combinations;
- passed, failed, blocked, and not-applicable cases;
- known limitations and deferred capabilities;
- evidence artifact hashes and independent reviewers;
- whether the result is M1 working core, M2 scoped functional parity, or M3 production qualification.

## 6. Suggested presentation narrative

### Slide 1 — The honest headline

> AEGIS is building an independently engineered SCM capability set inspired by public enterprise SCM requirements. It is not a source clone and is not yet ARCON-equivalent.

### Slide 2 — The shared problem

Both systems address the same operational problem: turn approved configuration baselines into repeatable assessment, evidence, risk treatment, remediation, reassessment, and audit reporting.

### Slide 3 — The meaningful difference

ARCON is a mature commercial product with vendor-owned coverage, integrations, support, and operational evidence. AEGIS is an open, inspectable implementation whose scope must be proven feature by feature.

### Slide 4 — AEGIS architecture

Use the AEGIS diagram and highlight the API, workers, PostgreSQL, collectors, adapters, and explicit fixture/live boundary.

### Slide 5 — What is already real

Show the tested assessment-integrity improvements: strict policy/control binding, simulation isolation, revalidation semantics, not-assessed metrics, RBAC/object access, and regression coverage.

### Slide 6 — What is not yet proven

Show the gap matrix: live target coverage, content breadth, durable execution, real integrations, drift history, HA/recovery, scale, and independent qualification.

### Slide 7 — The road to parity

Present the five phases above and explain that each phase ends in evidence, not a feature-count claim.

### Slide 8 — The claim we can defend

> AEGIS has a test-covered SCM foundation and selected scoped parity with publicly documented SCM workflows. Further functional and production parity requires completion of the frozen support matrix and acceptance gates.

## 7. Evidence and source policy

Use these documents together:

- [Functional parity plan](../plans/arcon-functional-parity/README.md)
- [Requirements traceability](../plans/arcon-functional-parity/requirements.md)
- [Acceptance and release gates](../plans/arcon-functional-parity/acceptance.md)
- [AEGIS backend README](../../backend/scm-platform/README.md)

Public ARCON sources should be cited as capability discovery references, not as proof of proprietary internals. The ARCON diagram in this package is intentionally labeled as a public reference model.

Primary public discovery source: [ARCON Security Compliance Management](https://arconnet.com/security-compliance-management/). Because public product pages do not provide a complete internal architecture or conformance specification, this briefing deliberately avoids asserting ARCON-specific database, queue, service, collector, HA, certification, or scale details without independent evidence.

Do not use the phrases “clone,” “complete parity,” “ARCON-equivalent,” “certified,” “enterprise-ready,” or “production-qualified” unless the corresponding scope, evidence, and gate are published.
