# ARCON SCM Documentation Pack

> Scope: Security Configuration/Compliance Management documentation for an ARCON SCM-style enterprise tool.
>
> Status: Study + implementation reference. Vendor-specific UI labels, API endpoints, database schema, and installer steps must be validated against the official ARCON deployment/admin guide before production use. Because naturally, enterprise tools hide the good bits behind PDFs and partner portals.

## What this pack contains

| File | Purpose |
|---|---|
| `01-product-overview.md` | Simple product explanation, goals, users, capabilities |
| `02-functional-requirements.md` | Detailed functional requirements by module |
| `03-architecture.md` | Logical architecture, components, integrations, data flows |
| `04-data-model.md` | Core entities, relationships, schema-style reference |
| `05-api-design.md` | REST API proposal for SCM-style implementation/integration |
| `06-dev-guide.md` | Developer setup, repo layout, coding standards, feature workflow |
| `07-scanning-engine.md` | Scanner design, controls, policies, execution lifecycle |
| `08-security-compliance.md` | Security controls, RBAC, audit, compliance mapping |
| `09-deployment-operations.md` | Deployment, configuration, monitoring, backup, DR, runbooks |
| `10-testing-qa.md` | Test strategy, test cases, automation, acceptance criteria |
| `11-sprint-roadmap-40.md` | 40-sprint/phased roadmap from discovery to maturity |
| `12-glossary.md` | Terms explained in simple words |

## One-line definition

SCM checks whether IT assets such as servers, databases, network devices, and applications follow approved security configuration baselines, then reports risks, manages remediation, tracks exceptions, and produces audit evidence.

## Core lifecycle

```text
Discover assets
  -> define baseline policies
  -> map policies to asset groups
  -> scan assets
  -> compare actual vs expected configuration
  -> calculate risk
  -> assign remediation
  -> approve exception if needed
  -> rescan and validate
  -> report to audit/management
```

## Public-source grounding

Public ARCON material describes SCM as a centralized platform for detecting, assessing, and mitigating risks associated with compliance gaps across IT assets, with automatic risk review, workflow management, exception management, dashboards, audits, and reporting. Public ARCON pages also position SCM around standards such as PCI DSS, ISO 27001, SOX, HIPAA, NIST 800-53, CIS benchmarks, COBIT, and similar frameworks.

## Important assumptions

This pack is written for learning, planning, and developer documentation. It does not claim to reproduce proprietary ARCON internals. Where exact vendor details are unknown, the documentation uses standard SCM design patterns and clearly marks integration points as implementation-specific.
