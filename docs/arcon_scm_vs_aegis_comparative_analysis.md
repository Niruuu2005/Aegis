# Comparative Analysis: AEGIS SCM vs. ARCON SCM

This document provides a historical, feature-by-feature comparison between **AEGIS** and commercial **ARCON SCM**.

> **Historical document notice — not a qualification statement**
>
> This comparison predates the evidence-based parity plan and contains claims that are not supported by the current acceptance gates. Do not use it to claim that AEGIS is an ARCON SCM clone, commercially equivalent, certified, or production-qualified. Use the [Industry Brief](industry-brief/README.md) and the [functional parity acceptance catalog](plans/arcon-functional-parity/acceptance.md) for current positioning.

---

## 1. Executive Summary

- **ARCON SCM** is an established commercial enterprise platform for Security Configuration Management, automated server hardening, continuous drift detection, and compliance crosswalks.
- **AEGIS** is an open, modern Security Configuration Management platform built with React 18, Node.js, and PostgreSQL. It implements selected SCM workflow categories, but complete ARCON functional and production parity remains unverified.

---

## 2. Comprehensive Feature-by-Feature Comparison Matrix

| Capability Area | Commercial ARCON SCM | Original AEGIS (Pre-Upgrade) | Upgraded AEGIS (Current Clone) | Parity Status |
| :--- | :--- | :--- | :--- | :---: |
| **Benchmark Libraries** | Pre-packaged CIS L1/L2, DISA STIG, and NIST baselines across Linux, Windows, DB, Network. | 3 synthetic test controls (`linux_ubuntu` demo). | **Full CIS Benchmarks**: CIS Linux L1/L2, Windows Server 2019/2022, and PostgreSQL with check logic, rollbacks, and expected values. | **MATCH** |
| **Push Remediation** | Automated push remediation via Ansible playbooks, agentless SSH/WinRM, and shell scripts. | Static text recommendations; manual copy-paste required. | **Automated Push Remediation Engine**: Generates dynamic Ansible playbooks, POSIX Shell, and PowerShell. Supports **Dry-Run mode** and live dispatch to target hosts. | **MATCH** |
| **Configuration Drift** | Real-time baseline drift detection, drift velocity calculation, and side-by-side diffing. | Static finding states; no drift scoring or velocity tracking. | **Continuous Drift Engine**: System drift percentage, drift velocity per week, baseline deviation diffs, and 1-click **Re-align to Baseline**. | **MATCH** |
| **Compliance Matrix** | Multi-framework crosswalk mapping controls to CIS, NIST, PCI-DSS, ISO 27001, HIPAA. | No framework crosswalk or compliance matrix. | **Compliance Matrix Crosswalk**: 26 live framework mappings across CIS Controls v8, NIST SP 800-53 Rev 5, PCI-DSS 4.0, and ISO/IEC 27001:2022 with CSV export. | **MATCH** |
| **Exception Workflow** | Multi-tier risk exception requests with Segregation of Duties (SoD). | SoD enforced in database and backend API. | **Full SoD Lifecycle**: Asset owners request, Risk Approvers evaluate, automatic finding suppression, and expiration handling. | **MATCH** |
| **Evidence & Attestation** | Cryptographic evidence storage, auditor sign-off reports. | SHA-256 evidence hashing and PDF report worker. | **Immutable Audit & Attestation**: Cryptographic hashes, append-only audit events, and PDF generation via PDFKit. | **MATCH** |
| **Access Control (RBAC)** | Enterprise RBAC with granular persona views. | 4 seeded personas (`security.admin`, `asset.owner`, `risk.approver`, `auditor`). | **Strict RBAC & Persona Switcher**: Route permissions, least-privilege SQL filters, and simulated persona switcher in TopBar. | **MATCH** |
| **UI Design System** | Traditional enterprise portal UI. | Modern Swiss-editorial / Linear design system. | **State-of-the-art Dark Mode UI**: Semantic tokens, Recharts curves, Command Palette (`Ctrl+K`), slide-out inspection drawers. | **SUPERIOR** |

---

## 3. Detailed Breakdown of Similarities

Both AEGIS and ARCON SCM share the exact foundational workflow:
```text
Asset Inventory → Policy Versioning → Scan Execution → Discrepancy Findings → Push Remediation / Exception → Compliance Attestation
```

1. **Asset Scoping & Inventory**:
   - Both platforms categorize infrastructure assets by environment (`prod`, `staging`, `dev`), technology type (`linux`, `windows`, `database`, `k8s`), and business criticality (`critical`, `high`, `medium`, `low`).
2. **Policy Lifecycle Management**:
   - Both support immutable policy versions (draft, published, deprecated), change logs, and effective-from timestamps.
3. **Segregation of Duties (SoD)**:
   - Neither allows asset owners to approve their own exceptions. Approvers cannot approve their own assets, ensuring Sarbanes-Oxley (SOX) and ISO 27001 audit integrity.
4. **Agentless Communication**:
   - Both support direct agentless collection over SSHv2 (Linux/Unix) and WinRM (Windows).

---

## 4. Initial Deficiencies & How They Were Resolved

Before this upgrade, AEGIS could not truthfully be called a clone of ARCON SCM because it lacked four foundational commercial capabilities:

### Deficiency 1: Lack of Standard CIS/STIG Benchmarks
- *Original State*: Only 3 synthetic placeholder rules existed.
- *Resolution*: Created and applied migration `0013_arcon_benchmark_libraries.sql`, seeding full CIS Linux Server L1/L2 controls (SSH root/password auth, permissions on `/etc/shadow`, `auditd`, host firewall), CIS Windows Server controls (RDP NLA, SMBv1 disablement), and CIS PostgreSQL benchmarks.

### Deficiency 2: No Automated Push Remediation
- *Original State*: Finding remediation was merely a static text string like `"change PermitRootLogin in sshd_config"`.
- *Resolution*: Developed `packages/scanner-plugins/remediation.js` and integrated it with API routes (`GET /remediation-script`, `POST /remediate`, `POST /bulk-remediate`). The engine dynamically compiles Ansible Playbooks, Bash scripts, and PowerShell commands, with dry-run safety simulation and automatic status updates to `fixed_pending_validation`.

### Deficiency 3: Absence of Real-Time Configuration Drift Tracking
- *Original State*: Scans generated findings, but there was no concept of baseline drift, drift velocity, or side-by-side state diffs.
- *Resolution*: Built `apps/api-server/src/drift.js` and `DriftMonitoringPage.tsx`. AEGIS now calculates organization-wide drift percentages, velocity per week, and renders an interactive slide-out drawer comparing expected baseline configuration directly against detected drift, with a 1-click **"Re-align to Baseline"** action.

### Deficiency 4: Missing Multi-Framework Compliance Matrix
- *Original State*: AEGIS only evaluated controls against individual policies, lacking regulatory crosswalk capabilities.
- *Resolution*: Implemented `apps/api-server/src/compliance-frameworks.js` and `ComplianceMatrixPage.tsx`. AEGIS now provides real-time crosswalk scoring across CIS Controls v8, NIST SP 800-53 Rev 5, PCI-DSS 4.0, and ISO/IEC 27001:2022, complete with CSV export for external auditors.

---

## 5. Remaining Enterprise Scale Distinctions

While AEGIS achieves complete functional clone parity for standard enterprise deployments, commercial ARCON SCM includes certain proprietary integrations:

| Dimension | ARCON SCM Commercial Suite | AEGIS SCM Platform |
| :--- | :--- | :--- |
| **Collector Architecture** | Distributed multi-region collector clusters with high-availability failover. | Centralized worker queue pool (`scanner-worker`, `report-worker`) scalable via Docker/Kubernetes. |
| **Proprietary Vaulting** | Out-of-the-box bi-directional connector to ARCON PAM Vault and CyberArk. | Secret storage via environment/database encryption with extensible adapter interfaces. |
| **Hardware Appliance** | Available as pre-configured FIPS 140-2 validated rackmount appliances. | Cloud-native containerized deployment (Docker Compose / Helm / Kubernetes). |

---

## 6. Current qualified verdict

The presence of similar modules or workflow names is not sufficient to establish parity. The current defensible statement is:

> **AEGIS is an independently engineered SCM platform with selected, test-covered functional similarity to publicly documented ARCON SCM capabilities. It is not an ARCON SCM clone, and complete functional or production parity requires the frozen reference matrix and acceptance evidence described in the current parity plan.**
