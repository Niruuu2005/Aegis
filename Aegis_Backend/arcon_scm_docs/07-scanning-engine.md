# 07 - Scanning Engine

## 1. Purpose

The scanning engine collects configuration data from assets, evaluates it against policy controls, records evidence, and generates control results.

## 2. Scanner responsibilities

- Receive scan job.
- Load asset metadata.
- Load policy version and controls.
- Retrieve credentials securely.
- Connect to asset.
- Execute checks.
- Normalize collected values.
- Evaluate pass/fail.
- Save evidence and results.
- Report status.

## 3. Scan lifecycle

```text
queued
  -> assigned_to_worker
  -> credential_resolved
  -> connecting
  -> collecting_evidence
  -> evaluating_controls
  -> uploading_results
  -> completed / failed / timeout
```

## 4. Control definition

A control should include:

- Unique code
- Title
- Description
- Technology type
- Severity
- Expected value
- Check method
- Remediation
- Framework mapping
- Applicability rules

Example:

```yaml
control_code: LNX-SSH-001
title: Disable SSH root login
technology_type: linux
severity: critical
expected_value:
  PermitRootLogin: "no"
check:
  plugin: linux.file_key_value
  path: /etc/ssh/sshd_config
  key: PermitRootLogin
  operator: equals
  value: "no"
remediation: |
  Edit /etc/ssh/sshd_config and set PermitRootLogin no.
  Restart sshd after change approval.
frameworks:
  CIS: "5.2.8"
```

## 5. Result states

| State | Meaning |
|---|---|
| pass | Actual value matches expected value |
| fail | Actual value violates expected value |
| not_applicable | Control does not apply to asset |
| error | Check could not complete because of technical issue |
| skipped | Control intentionally skipped by scan config |

## 6. Evidence model

Evidence should prove why a control passed or failed.

Example:

```json
{
  "source": "/etc/ssh/sshd_config",
  "collected_value": "yes",
  "expected_value": "no",
  "command": "read file via secure collector",
  "collected_at": "2026-06-04T10:30:00Z",
  "worker_id": "scanner-01",
  "evidence_hash": "sha256:..."
}
```

Do not store sensitive values unmasked unless absolutely required.

## 7. Scanner modes

### 7.1 Agentless scanning

Scanner connects remotely using protocols like SSH, WinRM, API, SNMP, or database connection.

Pros:

- No agent installation.
- Easier initial rollout.
- Good for periodic checks.

Cons:

- Requires network reachability.
- Credential management is sensitive.
- May be slower at large scale.

### 7.2 Agent-based scanning

Agent installed on target asset collects local configuration.

Pros:

- Better local visibility.
- Less reliance on inbound network access.
- Can support near-real-time drift detection.

Cons:

- Agent deployment and lifecycle overhead.
- Compatibility management.
- Agent hardening required.

### 7.3 API-based scanning

Used for cloud, SaaS, and modern platforms.

Pros:

- Clean integration model.
- Good for cloud permissions and managed services.

Cons:

- API rate limits.
- Provider-specific schemas.
- Permission scoping complexity.

## 8. Plugin categories

| Plugin type | Example checks |
|---|---|
| Linux | SSH config, password policy, sudoers, auditd, services, file permissions |
| Windows | Local security policy, RDP, audit policy, services, registry, firewall |
| Database | Password profile, audit logging, default accounts, privileges, encryption |
| Network | Telnet, SNMP, SSH version, logging, ACLs, NTP, AAA |
| Middleware | TLS settings, admin console exposure, insecure defaults |
| Cloud | IAM policies, public exposure, logging, encryption, key rotation |

## 9. Linux check examples

### SSH root login

Expected:

```text
PermitRootLogin no
```

Fail if:

```text
PermitRootLogin yes
```

### Audit service

Expected:

```text
auditd service running
```

Fail if service is stopped or disabled.

### Password length

Expected:

```text
minlen >= 12
```

Fail if minimum length is lower.

## 10. Windows check examples

### Guest account

Expected:

```text
Guest account disabled
```

### Password history

Expected:

```text
Remember at least 24 passwords
```

### RDP network level authentication

Expected:

```text
NLA enabled
```

## 11. Database check examples

### Default accounts

Expected:

```text
Default/demo accounts disabled or locked
```

### Audit logging

Expected:

```text
Audit logging enabled for privileged actions
```

### Password expiry

Expected:

```text
Password expiry configured according to policy
```

## 12. Network device check examples

### Telnet disabled

Expected:

```text
Telnet disabled; SSH enabled
```

### SNMP version

Expected:

```text
SNMPv3 used; SNMPv1/v2c disabled or restricted
```

### Logging

Expected:

```text
Syslog configured to central collector
```

## 13. Applicability rules

Controls should not blindly apply to everything.

Example:

```yaml
applies_when:
  technology_type: linux
  os_family: rhel
  version_gte: 8
```

If the asset is Ubuntu, the result should be `not_applicable`, not failed. Failing irrelevant checks is how dashboards become decorative lies.

## 14. Risk evaluation

Basic logic:

```text
if result = fail:
  create/update finding
  calculate risk
elif result = pass:
  close existing finding if validation required is satisfied
elif result = error:
  create scan error, not compliance failure
```

Errors should not automatically become compliance failures unless policy says so.

## 15. Performance considerations

- Batch controls by connection session.
- Reuse SSH/API session where safe.
- Avoid running heavy checks during business peak hours.
- Use timeouts per plugin.
- Stream results for large scans.
- Compress evidence where needed.
- Use worker autoscaling for large environments.

## 16. Scanner security

- Scanner credentials must be least-privileged.
- Secrets retrieved just-in-time.
- Credentials must not be cached longer than necessary.
- Worker logs must mask sensitive output.
- Plugins must be reviewed before deployment.
- Scanner host must be hardened.
- Use network allowlists.
- Verify server identity where possible.

## 17. Scanner acceptance criteria

- Handles unreachable assets gracefully.
- Stores evidence for every completed control.
- Does not expose secrets in logs.
- Supports retry and timeout.
- Supports at least one Linux, one Windows, one database, and one network control family for MVP.
- Produces deterministic pass/fail results.
