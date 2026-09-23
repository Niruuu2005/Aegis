# AEGIS Documentation Index

Welcome to the documentation suite for **AEGIS**, an open-source Security Configuration Management platform.

The current execution baseline is the **[Functional Parity Implementation Plan](plans/arcon-functional-parity/README.md)**, with [requirements traceability](plans/arcon-functional-parity/requirements.md) and [acceptance/release gates](plans/arcon-functional-parity/acceptance.md). Full ARCON parity and production readiness remain unverified; older comparison and progress documents are historical claims, not qualification evidence.

For an industry-facing explanation, use the **[AEGIS and ARCON SCM Industry Brief](industry-brief/README.md)**. It includes a capability comparison, a scoped parity roadmap, and presentation-ready architecture diagrams.

---

## 📚 Documentation Navigation

### 1. Architectural & Strategic Overviews
- **[AEGIS Technical Architecture & Functionality Comparison](AEGIS_Technical_Architecture_and_Comparison.md)**: **(Featured)** Complete technical specification, Mermaid diagrams (topology, ERD, sequence, drift flowchart), schema dictionary, cryptography, dual-mode frontend, and 12-dimension commercial SCM comparison matrix.
  - 📄 **[Download Complete Technical Architecture & Comparison PDF (41 Pages)](AEGIS_Technical_Architecture_and_Comparison.pdf)**: Publication-grade PDF compilation featuring embedded high-resolution SVG blueprints for ARCON SCM and AEGIS SCM, entity relationships, sequence diagrams, and mathematical entropy formulations.
- **[Comparative Analysis: AEGIS vs. ARCON SCM](arcon_scm_vs_aegis_comparative_analysis.md)**: Historical comparison; its parity claims are superseded by the current implementation plan and require evidence-based qualification.
- **[ARCON Overview & ARCON SCM Deep Dive](arcon_overview_and_scm_details.md)**: Profile of ARCON as an enterprise cybersecurity provider and detailed technical anatomy of the ARCON SCM tool.
- **[AEGIS Implementation Progress](aegis_implementation_progress.md)**: Chronological progress report documenting repository setup, test hardening, feature development, and browser verification.

---

### 2. Backend Documentation (`docs/backend/`)
- **[Backend Architecture](backend/backend_architecture.md)**: Core services, asynchronous workers, microservices topology, and operational security model.
- **[REST API Reference](backend/api_reference.md)**: Comprehensive specification of endpoints (Auth, Assets, Policies, Scans, Drift, Compliance Matrix, Remediation).
- **[Scanner & Remediation Engine](backend/scanner_and_remediation_engine.md)**: Details on SSH/WinRM collectors, CIS evaluation rules, and the automated Ansible/Shell push remediation pipeline.
- **[Database Schema & Migrations](backend/database_and_migrations.md)**: PostgreSQL schemas, tables (`framework_mappings`, `controls`, `findings`), and migration sequence (0001 to 0013).
- **[Operations & Testing](backend/operations_and_testing.md)**: Local deployment, environment setup, running tests (58 passing tests), and foundation validation.

---

### 3. Frontend Documentation (`docs/frontend/`)
- **[Frontend Architecture](frontend/frontend_architecture.md)**: React 18, TypeScript, Vite, routing, and RBAC permission model.
- **[Pages & Features Guide](frontend/pages_and_features.md)**: Detailed breakdown of all 11 console views, focusing on the Multi-Framework Compliance Matrix, Configuration Drift Monitoring, and Findings Push Remediation.
- **[Design System](frontend/design_system.md)**: Swiss-editorial / Linear design tokens, semantic dark-mode palette, and component primitives.
- **[State & Services Integration](frontend/state_and_services.md)**: React contexts (`AuthContext`, `ToastContext`, `ThemeContext`) and API client integration.
