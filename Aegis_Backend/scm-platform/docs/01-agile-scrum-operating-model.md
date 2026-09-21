# Agile Scrum Operating Model

## 1. Delivery model

Use a two-week Scrum sprint model with an iterative release loop. The 40-sprint roadmap from the source docs becomes the long-range product roadmap, while this operating model defines how each sprint is planned, executed, reviewed, validated, and migrated forward.

## 2. Core principle

Every sprint must produce one of these:

- A working product increment.
- A validated architecture or migration decision.
- A tested integration path.
- An audited operational capability.

Documentation-only output is acceptable in discovery sprints, but implementation sprints must ship testable increments.

## 3. Scrum roles

| Role | Responsibility |
|---|---|
| Product Owner | Owns backlog, priority, scope, acceptance criteria, and stakeholder sign-off |
| Scrum Master / Delivery Lead | Runs ceremonies, removes blockers, tracks delivery health |
| Security Architect | Owns security controls, threat model, RBAC, encryption, auditability |
| Platform Architect | Owns architecture, deployment topology, migration design, non-functional requirements |
| Engineering Team | Builds services, workers, UI, tests, migrations, and integrations |
| QA / Test Lead | Owns test strategy, regression, UAT scripts, automation gates |
| Compliance Lead | Owns framework mapping, audit evidence, reporting acceptance |
| Operations Lead | Owns deployment, monitoring, backup, DR, runbooks, handover |

## 4. Sprint loop

```text
Backlog refinement
  -> sprint planning
  -> implementation and daily inspection
  -> test and security validation
  -> migration/rollback validation
  -> sprint review
  -> retrospective
  -> release or carry-forward decision
```

## 5. Sprint ceremonies

| Ceremony | Cadence | Output |
|---|---|---|
| Backlog refinement | Weekly | Ready stories with estimates and acceptance criteria |
| Sprint planning | Start of sprint | Sprint goal, committed stories, capacity plan |
| Daily scrum | Daily | Progress, blockers, scope adjustments |
| Architecture/security checkpoint | Mid-sprint or as needed | Decisions, ADR updates, risk review |
| Test readiness review | Before sprint review | Evidence that acceptance criteria were tested |
| Sprint review | End of sprint | Demo, stakeholder feedback, acceptance/rejection |
| Retrospective | End of sprint | Process improvements for next sprint |

## 6. Definition of ready

A story is ready only when:

- Business value is clear.
- Requirement source is linked.
- Acceptance criteria are testable.
- Data/API changes are identified.
- RBAC and audit implications are known.
- Migration and rollback impact is understood.
- Dependencies are listed.
- Non-functional requirements are called out.

## 7. Definition of done

A story is done only when:

- Implementation works in the target environment.
- Unit tests are added or updated.
- Integration or E2E tests are added where needed.
- API contract and migrations are updated if applicable.
- Audit logging is implemented for state changes.
- RBAC and object-level authorization are enforced.
- Secrets are not logged or returned.
- Documentation and runbooks are updated.
- Migration and rollback are tested or explicitly waived.
- No known critical or high security issue remains.

## 8. Agile release layers

| Layer | Sprint range | Release objective |
|---|---|---|
| Discovery release | 1-4 | Approved scope, requirements, architecture, data model, API baseline |
| Foundation release | 5-8 | Repo, CI/CD, auth, RBAC, audit, asset inventory MVP |
| Policy release | 9-12 | Asset groups, policy versions, controls, immutable publishing |
| Scanner release | 13-16 | Scan jobs, workers, Linux/Windows MVP checks, evidence |
| Findings release | 17-20 | Result storage, risk, findings, remediation |
| Exception/reporting release | 21-24 | Exception workflows and dashboard MVP |
| Integration release | 25-32 | Reports, notifications, ticketing, CMDB, vault/PAM, SIEM, SSO/MFA |
| Scale/hardening release | 33-36 | Performance, scanner scale-out, evidence retention, security hardening |
| Production release | 37-40 | Backup, DR, UAT, pilot, full production rollout |

## 9. Iteration pattern per feature

Each feature should move through four iterations:

| Iteration | Purpose | Example for scanner |
|---|---|---|
| Contract | Define API, DTOs, schema, permissions, audit events | Scan batch API and job schema |
| Thin slice | Build minimal happy path | Queue dummy scan job and complete it |
| Hardening | Add validation, errors, retries, RBAC, tests | Timeout, retry, worker heartbeat |
| Migration readiness | Validate data migration, rollback, observability | Backfill job status, health metrics |

## 10. Scrum board states

Use these states for every story:

```text
Backlog
  -> Ready
  -> In Sprint
  -> In Development
  -> Code Review
  -> Test
  -> Security/Compliance Review
  -> Migration Review
  -> Product Review
  -> Done
```

## 11. Sprint metrics

Track these metrics:

- Planned vs completed story points.
- Escaped defects.
- Test pass rate.
- Critical/high security findings.
- Open migration risks.
- Scope changes during sprint.
- Lead time from ready to done.
- Operational readiness checklist completion.

## 12. Backlog prioritization

Prioritize using this order:

1. P0 requirements that unblock other modules.
2. Security, RBAC, auditability, and migration foundation.
3. User-visible workflows needed for MVP validation.
4. P1 production-readiness items.
5. Integrations and scale.
6. Maturity features.

## 13. Sprint exit gate

At the end of every sprint, answer:

- What increment is demonstrable?
- Which requirements are now covered?
- Which tests prove it?
- What changed in schema/API?
- How would it be rolled back?
- What security assumptions changed?
- What operational runbook needs updating?
- What is the next smallest useful increment?

## 14. Migration-first scrum rule

No sprint is accepted if it introduces data, API, credential, evidence, or integration changes without one of the following:

- A forward migration.
- A rollback path.
- A documented compatibility plan.
- A deliberate non-reversible decision recorded in an ADR.
