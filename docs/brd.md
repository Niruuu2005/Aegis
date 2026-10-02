# AEGIS SCM — Business Requirements Document (BRD)

> **Document Version:** 2.1  
> **Status:** Approved Baseline  
> **Domain:** Enterprise Security Configuration Management (SCM)  
> **Target Scope:** Backend Business Capabilities & Architectural Comparison  

---

## 1. Executive Summary

Modern enterprise IT environments span hybrid clouds, virtual machines, bare-metal servers, databases, and container clusters. Maintaining consistent, hardened configurations across thousands of heterogenous assets is critical to defending against zero-day exploits, unauthorized lateral movement, and compliance penalties.

**AEGIS SCM** provides an automated, continuous, and auditable configuration baseline enforcement platform. This document defines the business drivers, stakeholder outcomes, functional capabilities, and competitive positioning guiding the AEGIS backend microservices architecture.

---

## 2. Business Problem Statement

Enterprise organizations face four critical security configuration challenges:
1. **Configuration Drift & Entropy:** Systems deviate from authorized baselines over time due to ad-hoc patches, manual emergency fixes, and software updates.
2. **Audit Fatigue & Manual Validation:** Preparing for compliance audits (PCI-DSS, NIST, CIS, ISO) requires weeks of manual evidence gathering and error-prone spreadsheet tracking.
3. **Operational Risk of Remediation:** Uncontrolled or untested remediation scripts can inadvertently cause production service outages.
4. **Credential & Network Sprawl:** Monolithic scanning architectures require broad, high-privilege credentials and risky inbound firewall rules into sensitive production segments.

---

## 3. Target Stakeholders & Personas

| Persona | Role | Primary Needs |
| :--- | :--- | :--- |
| **CISO / Head of Security** | Executive Leadership | Real-time posture visibility, executive risk dashboards, quantified drift velocity, verified compliance certifications. |
| **SecOps Engineer** | Operational Security | Automated benchmark scanning, prompt alerts on unauthorized configuration changes, reproducible finding triage. |
| **Compliance Officer** | Audit & Assurance | Cryptographically verifiable evidence exports, multi-framework regulatory crosswalks, immutable audit trails. |
| **Infrastructure / DevOps Admin** | Asset & System Owner | Non-intrusive scanning, clear remediation guidance, dry-run safety modes, formal exception request workflows with Segregation of Duties. |

---

## 4. Core Business Capabilities

### 4.1 Asset Governance & Contextual Criticality
- Maintain an accurate inventory of all target infrastructure (Linux, Windows Server, Database, Cloud, Network).
- Assign business criticality tiers (Tier 0: Domain Controllers / Core DBs to Tier 3: Non-sensitive staging).
- Group assets logically by organizational unit, network zone, environment, and compliance scope.
- Zero plaintext credential storage: link assets to enterprise secrets engines via secure URI references (`vault://...`).

### 4.2 Benchmark & Policy Governance
- Maintain version-controlled, immutable baselines based on authoritative CIS Benchmarks.
- Support organizational customization (e.g., custom password complexity or internal port policies).
- Multi-framework regulatory crosswalk: automatically map a single technical control check to multiple industry standards (CIS Controls v8, NIST SP 800-53 Rev 5, PCI-DSS 4.0, ISO/IEC 27001:2022).

### 4.3 Asynchronous Non-Disruptive Assessment
- Execute assessments asynchronously on demand or on recurring schedules.
- Provide zone-isolated scanning via distributed collectors: scanning agents initiate outbound connections to the control plane, eliminating inbound Internet exposure.
- Enforce concurrency limits, job leasing, and execution timeouts to prevent resource starvation on target systems.

### 4.4 Continuous Drift Calculation
- Calculate system configuration drift rate and **Drift Velocity (% deviation per week)**.
- Generate granular, side-by-side diffs comparing approved baseline values against detected target states.

### 4.5 Push Remediation & Safety Verification
- Generate native remediation artifacts: Ansible Playbooks (`.yml`), POSIX Shell (`.sh`), and PowerShell (`.ps1`).
- Enforce a **Dry-Run Mode** enabling engineers to simulate changes before applying modifications to live infrastructure.
- Require positive re-validation: findings cannot transition to `CLOSED` without an automated verification scan proving compliance.

### 4.6 Risk Exceptions & Segregation of Duties (SoD)
- Enable asset owners to submit formal exception requests when business constraints prevent immediate remediation.
- Mandate business justifications, compensating controls, expiration dates, and risk owner sign-offs.
- Enforce strict Segregation of Duties: individuals who submit an exception request are programmatically blocked from approving it.

### 4.7 Tamper-Evident Auditability & Attestation
- Record every administrative action, scan execution, exception approval, and policy update in an append-only, cryptographically verifiable ledger.
- Export audit evidence packages (PDF/CSV) with tamper-resistant metadata and execution timestamps.

---

## 5. Architectural Capability Comparison Matrix (12 Dimensions)

| Dimension | Legacy Commercial SCM Appliance | AEGIS Cloud-Native Microservices | Business Advantage of AEGIS |
| :--- | :--- | :--- | :--- |
| **1. Delivery Model** | Proprietary physical/virtual appliance with vendor lock-in. | Cloud-native, containerized microservices (Docker / K8s). | Zero hardware appliance cost; flexible hybrid/multi-cloud deployment. |
| **2. Architecture** | Monolithic control server with shared database. | Decoupled microservices with database-per-service isolation. | High availability, independent horizontal scaling, zero-downtime upgrades. |
| **3. Execution Plane** | Centralized scanner requiring inbound firewall access to assets. | Outbound-only collectors located inside target network zones. | Eliminates network penetration risks; adheres to Zero-Trust networking. |
| **4. Benchmark Content** | Proprietary binary rules requiring vendor subscription. | Transparent, versioned CIS benchmark libraries (Linux, Win, DB). | Full transparency into control logic and custom enterprise baselines. |
| **5. Crosswalk Engine** | Manual spreadsheet mapping or expensive compliance modules. | Automated real-time matrix across CIS v8, NIST 800-53, PCI-DSS, ISO 27001. | Reduces audit preparation labor by $>85\%$. |
| **6. Remediation Safety** | Blind script push without dry-run simulation. | Tri-format generation (Ansible/Shell/PowerShell) with dry-run mode. | Prevents accidental production outages from faulty fix scripts. |
| **7. Drift Surveillance** | Periodic batch scans only. | Continuous drift tracking with weekly Drift Velocity (%/wk). | Detects unauthorized configuration changes before attackers exploit them. |
| **8. Governance & SoD** | Coarse administrative role toggles. | Mathematical Segregation of Duties (asset owner cannot self-approve). | Satisfies strict SOX, HIPAA, and ISO 27001 audit controls. |
| **9. Secrets Security** | Static credentials stored in appliance database. | Zero secrets in DB; dynamic JIT checkout via HashiCorp Vault. | Eliminates high-privilege credential theft and database leaks. |
| **10. Evidence Verifiability** | Vendor database records subject to manual tampering. | Cryptographic SHA-256 evidence hashing and append-only audit ledger. | Forensically sound audit defense and tamper-evident attestation. |
| **11. Environment Parity** | Divergent configurations between dev, test, and production. | Identical container images run across Local, CI, Staging, and Prod. | Eliminates "works on my machine" failures in production deployments. |
| **12. Extensibility** | Proprietary SDK with slow vendor release cycles. | Open REST APIs (`/api/v1/*`), AMQP events, and standard JSON schemas. | Effortless integration into enterprise SIEM (Splunk) and ITSM (ServiceNow). |

---

## 6. Success Metrics & Key Performance Indicators (KPIs)

| KPI | Target Metric | Business Benefit |
| :--- | :--- | :--- |
| **Drift Time-to-Detect (TTD)** | $< 15\text{ minutes}$ from scan execution | Rapid containment of accidental or malicious configuration changes. |
| **Audit Preparation Time** | Reduced by $> 85\%$ | Replaces manual surveys with 1-click cryptographically signed exports. |
| **Remediation Safety** | Zero unexpected outages from automated fixes | Enforced dry-run preview and pre-flight validation checks. |
| **Credential Exposure Risk** | Zero plaintext secrets in application databases | Complete transition to ephemeral Vault-brokered credentials. |
| **Scan Reliability** | $99.9\%$ assessment completion rate | Robust job leasing, retry with backoff, and dead-letter queue recovery. |
| **Service Availability** | $99.95\%$ uptime for control plane APIs | Fully decoupled microservices with independent scaling and failure isolation. |
