# 01 - Product Overview: Security Configuration Management / Security Compliance Management

## 1. Purpose

Security Configuration Management, often used together with Security Compliance Management, is a system that continuously checks whether enterprise IT assets are configured according to approved security policies.

The tool answers four simple questions:

1. What assets do we have?
2. Are they configured securely?
3. What risks exist because of bad configurations?
4. Who will fix them, approve exceptions, and prove closure?

## 2. Simple explanation

Think of SCM as a security inspector for IT infrastructure.

A normal inspector checks whether a building has fire exits, alarms, and safe wiring. SCM checks whether systems have secure password policies, disabled insecure services, enabled logs, controlled admin access, safe network settings, and compliant database configurations.

## 3. Business goals

- Reduce configuration-based security risks.
- Enforce security baselines consistently.
- Detect configuration drift.
- Support compliance audits with evidence.
- Track remediation ownership and closure.
- Reduce manual review effort.
- Provide dashboard visibility to security, audit, and leadership teams.

## 4. Technical goals

- Maintain an asset inventory.
- Define reusable policies and controls.
- Scan assets manually or by schedule.
- Compare actual system configuration against expected secure values.
- Calculate compliance score and risk severity.
- Generate findings with remediation guidance.
- Support exception approval workflows.
- Keep immutable audit logs.
- Integrate with ticketing, identity, email, SIEM, PAM, and CMDB systems.

## 5. Main users

| User type | Responsibilities |
|---|---|
| Security Administrator | Creates policies, runs scans, reviews risks |
| Compliance Manager | Maps controls to standards and prepares audit evidence |
| IT/System Owner | Fixes configuration issues on owned assets |
| Risk Approver | Approves temporary exceptions after reviewing risk |
| Auditor | Reviews reports, evidence, exceptions, and closure history |
| Platform Administrator | Manages users, integrations, schedules, system health |
| Developer/Integrator | Builds connectors, APIs, scan templates, dashboards |

## 6. Key modules

### 6.1 Asset Inventory

Stores details of systems being monitored.

Examples:

- Hostname
- IP address
- OS type
- Environment
- Owner
- Business criticality
- Location
- Tags
- Technology type

### 6.2 Policy Manager

Defines security rules and baselines.

Example policy: Linux Server Hardening Policy.

Example controls:

- Root login must be disabled.
- Password length must be at least 12 characters.
- Audit service must be running.
- Telnet must be disabled.

### 6.3 Scanner / Assessment Engine

Connects to assets and collects configuration evidence.

It compares collected values against controls and marks each control as passed, failed, not applicable, error, or skipped.

### 6.4 Risk Review

Converts failed controls into risk findings.

Severity can be calculated using:

- Control criticality
- Asset criticality
- Exposure
- Environment
- Compensating controls
- Existing exception status

### 6.5 Remediation Management

Assigns failed controls to owners and tracks closure.

Typical statuses:

- Open
- Assigned
- In progress
- Fixed pending validation
- Reopened
- Closed

### 6.6 Exception Management

Allows approved temporary deviations from policy.

Example: TLS 1.0 remains enabled for 30 days because of a legacy application dependency.

### 6.7 Dashboard and Reports

Shows compliance posture, risk trends, scan status, and audit evidence.

### 6.8 Audit Trail

Records who changed what, when, and why.

This includes:

- Policy changes
- Scan execution
- Finding updates
- Exception approvals
- User access changes
- Report generation

## 7. Typical workflow

```text
1. Onboard assets
2. Group assets by technology/environment
3. Select or create baseline policies
4. Map policies to asset groups
5. Run scan
6. Review compliance results
7. Assign remediation
8. Raise exceptions where needed
9. Rescan after fix
10. Generate audit report
```

## 8. Out of scope

SCM is not the same as these tools:

| Tool type | Difference |
|---|---|
| Vulnerability Scanner | Finds known CVEs and missing patches; SCM focuses on configuration and compliance |
| SIEM | Monitors logs and events; SCM checks posture and configuration state |
| PAM | Controls privileged access; SCM verifies whether configurations are compliant |
| EDR | Detects endpoint threats; SCM verifies endpoint configuration hygiene |

## 9. Success metrics

- Asset coverage percentage
- Policy coverage percentage
- Scan success rate
- Compliance score by asset group
- Number of critical findings
- Mean time to remediate
- Exception aging
- Repeat findings count
- Failed control trend
- Audit evidence completeness

## 10. Non-goals

- It should not silently change production systems without approval.
- It should not replace system hardening ownership.
- It should not become a spreadsheet disguised as software. Humanity has suffered enough.
