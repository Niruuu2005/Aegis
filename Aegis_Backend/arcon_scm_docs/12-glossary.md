# 12 - Glossary

## Asset

A system or resource that SCM checks.

Examples: Linux server, Windows server, Oracle database, firewall, cloud account.

## Baseline

The approved secure configuration standard.

Example: Root login disabled, audit logs enabled, password length at least 12.

## Policy

A collection of security controls for a technology or environment.

Example: Linux Production Hardening Policy.

## Control

One specific check inside a policy.

Example: Check whether SSH root login is disabled.

## Compliance

The asset follows the expected policy/control.

## Non-compliance

The asset does not follow the expected policy/control.

## Configuration drift

When an asset changes away from the approved baseline over time.

Example: Telnet was disabled last month but is now enabled.

## Scan

An assessment run that checks assets against policies.

## Evidence

Proof collected during a scan.

Example: Actual value from a configuration file.

## Finding

A tracked issue created when a control fails.

## Risk score

A numeric or categorical measure of how dangerous a finding is.

## Severity

The importance level of a control/finding.

Examples: critical, high, medium, low.

## Remediation

The action required to fix a finding.

## Exception

An approved temporary permission to leave a finding unresolved because of business or technical reasons.

## Compensating control

A different control used to reduce risk when the main fix cannot be applied immediately.

Example: If old TLS is required temporarily, restrict network access and monitor traffic.

## SLA

Service Level Agreement. A time limit for fixing a finding.

Example: Critical findings must be fixed in 7 days.

## Policy version

A specific published version of a policy. Scan results must always reference the version used.

## Scanner worker

A component that connects to assets and runs configuration checks.

## Agentless scan

A scan where SCM connects remotely without installing software on the target.

## Agent-based scan

A scan using software installed on the target system.

## API-based scan

A scan using platform APIs, commonly used for cloud and SaaS.

## Audit trail

A record of who did what, when, and why.

## CMDB

Configuration Management Database. A source of asset inventory data.

## SIEM

Security Information and Event Management. A system that collects and analyzes security logs/events.

## PAM

Privileged Access Management. A system that controls and monitors privileged/admin access.

## CIS Benchmark

A technical hardening guide for systems and platforms.

## ISO 27001

An international standard for information security management.

## PCI DSS

Security standard for payment card environments.

## NIST

US security framework/control standards widely used globally.

## SOX

Compliance requirements related to financial reporting controls.

## HIPAA

US healthcare data privacy/security regulation.

## COBIT

IT governance and management framework.
