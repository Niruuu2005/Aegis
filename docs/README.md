# AEGIS SCM — Documentation Index

Welcome to the authoritative documentation suite for **AEGIS**, an open-source Security Configuration Management platform engineered around a decoupled, independently testable microservices architecture.

---

## 🚀 Core Engineering Suite

All system requirements, architectural patterns, agent protocols, and implementation workflows are documented in this unified suite:

| Document | Description |
| :--- | :--- |
| **[project.md](project.md)** | **Project Master Overview**: Platform vision, core mission, microservices topology, technology stack, and phased backend transformation roadmap. |
| **[brd.md](brd.md)** | **Business Requirements Document (BRD)**: Enterprise drivers, stakeholder personas, 12-dimension commercial SCM capability comparison matrix, and business KPIs. |
| **[srs.md](srs.md)** | **Software Requirements Specification (SRS)**: Microservice functional specs (`FR-*`), complete REST API contracts, JSON payload schemas, mathematical drift formulations, and 16-entity data dictionary. |
| **[policy.md](policy.md)** | **Policy, Benchmark & Regulatory Governance Engine Specification**: Declarative Policy-as-Code architecture, pre-seeded CIS & DISA STIG benchmarks, OPA / Rego engine, SCAP / XCCDF parser, 26 regulatory crosswalks, custom policy builder, and formal waiver lifecycle. |
| **[microservices.md](microservices.md)** | **Microservices Architecture & Migration Blueprint**: Containerization standards, database-per-service isolation, execution plane collectors, expand/migrate/contract migrations, and Strangler Fig transition plan. |
| **[frontend.md](frontend.md)** | **Frontend Architecture & Console Reference**: React 18, TypeScript, Vite, Swiss-editorial design tokens, 11 enterprise console views, and API client integration. |
| **[agent.md](agent.md)** | **AI Agent Operating Protocol**: Agent persona, architectural boundaries, 5-phase operating lifecycle, and cross-session state persistence. |
| **[decision.md](decision.md)** | **Decision Log & Active Handoffs**: Living ledger of completed actions, active sprint status, next tasks, and Architecture Decision Records (**ADR-001** through **ADR-009**). |
| **[rule.md](rule.md)** | **Execution Flow Rules & Guardrails**: Non-negotiable architectural rules, validation gates, Rule 10 Mandatory Multi-Agent Handoff Protocol, Rule 11 Mandatory CLI Tool Synchronization & Step-by-Step Diagnostic Observability, pre-commit failure checks, and security requirements. |
| **[master_execution_plan.md](master_execution_plan.md)** | **Master Execution Plan & Evolution Roadmap**: Detailed architectural roadmap for closed-loop remediation (`remediation-service`), HashiCorp Vault server, Windows WinRM transport, and synthetic testing. |
| **[enterprise_100_percent_master_plan.md](enterprise_100_percent_master_plan.md)** | **Enterprise 100% Master Execution Plan**: Exhaustive, module-by-module engineering blueprint to systematically elevate AEGIS SCM from 76.1% to 100.0% completion across all 159 enterprise checklist criteria. |
| **[scm_enterprise_checklist_and_gap_analysis.md](scm_enterprise_checklist_and_gap_analysis.md)** | **Enterprise SCM Capabilities Checklist & Market Gap Analysis**: Comprehensive, granular 159-point checklist of what an enterprise SCM tool must have, marking completed `[x]` vs missing `[ ]` features across 10 functional domains with competitive analysis against Qualys, Tenable, and Wiz. |
| **[multi_device_end_to_end_evaluation.md](multi_device_end_to_end_evaluation.md)** | **Multi-Device Heterogeneous Audit & Market Comparative Evaluation Report**: Full end-to-end evaluation across 6 target platforms with comprehensive 8-vendor market comparison matrix (including ARCON SCM, Tanium, Qualys, Tenable, Wiz). |
| **[how_aegis_works.md](how_aegis_works.md)** | **How AEGIS SCM Works — Technical Architecture, State Theory & Execution Mechanics**: Exhaustive deep-dive into mathematical drift formulations, zero-footprint transports (SSH, WinRM AST, DB, K8s), Vault ephemeral credential zeroing, OPA Rego evaluation, eBPF kernel drift watchers, Merkle audit ledgers, and closed-loop remediation with automated rollback. |
| **[raw_execution_output.md](raw_execution_output.md)** | **Raw Live Terminal Execution & Audit Output Log**: Verbatim, unedited terminal transcripts, live multi-device SSH/WinRM audit outputs, PostgreSQL queries, and Merkle chain ledger states. |


---

## 🖼️ Architectural Diagrams (`diagrams/`)

High-resolution visual blueprints and relational models are available in the [`diagrams/`](diagrams/) directory:
- **[SCM Microservices Architecture Topology](diagrams/scm-microservices-topology.jpg)** (`.jpg`)
- **[AEGIS SCM Architecture Topology](diagrams/aegis-scm-architecture.svg)** (`.svg` / `.jpg`)
- **[Relational Entity Relationship Model (ERD)](diagrams/aegis-erd-schema-model.jpg)**
- **[Commercial SCM vs. AEGIS Architecture Comparison](diagrams/architectural-comparison.svg)** (`.svg` / `.jpg`)
