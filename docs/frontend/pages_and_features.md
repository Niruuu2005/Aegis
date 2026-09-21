# Frontend Pages & Feature Guide

The AEGIS Web Console provides 11 specialized views for security configuration management, audit attestation, and drift mitigation.

---

## 1. Multi-Framework Compliance Matrix (`ComplianceMatrixPage.tsx`)

A commercial ARCON SCM capability providing high-level posture summaries and granular control crosswalks:

- **Framework Posture Cards**:
  - Displays real-time compliance percentages, passed controls count, and critical/high failure tallies for **CIS Controls v8**, **NIST SP 800-53 Rev 5**, **PCI-DSS 4.0**, and **ISO/IEC 27001:2022**.
- **Interactive Framework Filtering**:
  - Quick-filter tabs (`ALL`, `CIS`, `NIST`, `PCI-DSS`, `ISO27001`) with live search.
- **Control Traceability Matrix Table**:
  - Displays Framework ID (e.g. `5.2.8`, `AC-3`), Control Code, Control Title, Severity, Mapping Strength (`direct`, `partial`), and Compliance Status.
- **Export Certification**:
  - One-click client-side CSV export of the compliance posture brief for external auditors.

---

## 2. Real-Time Configuration Drift Monitoring (`DriftMonitoringPage.tsx`)

Continuously tracks unauthorized configuration entropy against approved baselines:

- **Drift Velocity & Metrics**:
  - System Drift Rate (%), Drift Velocity per week, and Monitored Endpoints count.
- **Historical Drift Trend Area Chart**:
  - Visualizes compliance trajectory over time.
- **Monitored Infrastructure Endpoints Table**:
  - Lists hosts, environment, technology, open drifts count, and posture status (`IN_BASELINE`, `DRIFTED`, `CRITICAL_DRIFT`).
- **Baseline Deviation Diff Drawer**:
  - Clicking any asset slides out a comprehensive drawer showing:
    - Drift Severity Score (0-100)
    - Side-by-side **Expected Baseline State** vs. **Detected Active Drift State**
    - One-click **"Re-align to Baseline"** action that bulk-dispatches remediation playbooks across all drifted controls on that host.

---

## 3. Findings & Automated Remediation Modal (`FindingsPage.tsx`)

Centralized discrepancy triage and push-remediation execution:

- **Finding Metadata & SLA**:
  - Control code, affected asset, severity badge, SLA status, and current finding lifecycle state.
- **Auto-Remediate Action (⚡)**:
  - Opens the dedicated **ARCON SCM Automated Remediation Modal**:
    - **Ansible Playbook Tab**: Shows full YAML playbook with task definition, pre-flight checks, and rollback parameters.
    - **POSIX Shell Script Tab**: Shows portable Bash remediation script with `set -euo pipefail`.
    - **PowerShell Script Tab**: Shows Windows PowerShell commands.
    - **Dry-Run Button**: Simulates the fix without altering system state, logging output to an embedded terminal viewer.
    - **Apply Fix Now Button**: Dispatches live push remediation, confirms execution return code 0, and updates the finding to `fixed_pending_validation`.

---

## 4. Additional Core Pages

- **Security Posture Dashboard (`DashboardPage.tsx`)**: High-level KPI cards, recent scans timeline, and critical finding alert feeds.
- **Asset Inventory (`AssetsPage.tsx`)**: Searchable directory of hosts, databases, and Kubernetes clusters with tags and criticality ratings.
- **Asset Groups (`AssetGroupsPage.tsx`)**: Scopes and logical groupings (Production, Staging, DMZ).
- **Policies & Baselines (`PoliciesPage.tsx`)**: Versioned CIS benchmark configurations and control definitions.
- **Scans & Batch Jobs (`ScansPage.tsx`)**: Ad-hoc scan dispatching, scheduled scan schedules, and execution logs.
- **Risk Exceptions (`ExceptionsPage.tsx`)**: Operational risk acceptance workflow with Segregation of Duties approval gates.
- **Compliance Reports (`ReportsPage.tsx`)**: PDF compliance briefs generated asynchronously.
- **Audit Log (`AuditLogPage.tsx`)**: Immutable timeline of all system events and configuration changes.
- **Command Palette (`CommandPalette.tsx`)**: Linear/Alfred-style `Ctrl+K` quick action search modal.
