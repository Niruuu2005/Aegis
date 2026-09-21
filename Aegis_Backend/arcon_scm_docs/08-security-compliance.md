# 08 - Security and Compliance

## 1. Security objectives

The SCM platform handles sensitive infrastructure metadata, compliance evidence, and sometimes privileged connection paths. It must be treated as a high-value security system.

Objectives:

- Protect credentials and secrets.
- Protect evidence integrity.
- Enforce least privilege.
- Maintain complete auditability.
- Prevent unauthorized policy and exception changes.
- Support regulatory and internal compliance reporting.

## 2. Role-based access control

Recommended roles:

| Role | Access |
|---|---|
| Platform Admin | System configuration, integrations, user management |
| Security Admin | Policies, scans, findings, dashboards |
| Policy Manager | Create/edit/publish policies |
| Asset Owner | View assigned assets/findings, update remediation |
| Risk Approver | Approve/reject exceptions |
| Auditor | Read-only access to reports, evidence, audit logs |
| Report Viewer | Dashboard and report read access |
| Scanner Service Account | Internal worker permissions only |

## 3. Permission examples

| Permission | Meaning |
|---|---|
| asset.read | View assets |
| asset.write | Create/update assets |
| policy.create | Create policy drafts |
| policy.publish | Publish policy versions |
| scan.run | Run scans |
| finding.assign | Assign findings |
| exception.request | Request exception |
| exception.approve | Approve exception |
| report.generate | Generate reports |
| audit.read | Read audit trail |
| admin.manage_users | Manage users and roles |

## 4. Segregation of duties

Rules:

- User cannot approve their own exception request.
- Policy publisher should not be the only reviewer for critical baseline changes.
- Scanner service accounts cannot log in to UI.
- Auditors have read-only access.
- Asset owners cannot modify policy controls.

## 5. Authentication

Recommended:

- Enterprise SSO through SAML or OIDC.
- MFA for privileged roles.
- Session timeout.
- Device/IP restrictions for admin console where feasible.
- Local admin account only for break-glass, heavily monitored.

## 6. Secret management

Secrets include:

- Scanner credentials
- API tokens
- Database passwords
- Private keys
- Webhook signing keys

Requirements:

- Store secrets in external vault or encrypted secret store.
- Never display secrets after creation.
- Rotate secrets periodically.
- Log secret usage without exposing value.
- Use just-in-time retrieval for scanner jobs.

## 7. Encryption

| Area | Requirement |
|---|---|
| In transit | TLS 1.2+ minimum, TLS 1.3 preferred |
| At rest | Database encryption or disk encryption |
| Secrets | Field-level encryption or external vault |
| Evidence | Encrypt sensitive evidence |
| Backups | Encrypted backups |

## 8. Audit logging

Audit these actions:

- Login/logout/admin access
- User and role changes
- Asset create/update/delete
- Policy create/update/publish/retire
- Scan start/cancel
- Finding assignment/status changes
- Exception request/approval/rejection/revocation
- Report generation/download
- Integration configuration changes
- Credential reference changes

Audit log properties:

- Immutable
- Timestamped
- Actor identity
- Source IP
- Object changed
- Before/after values where safe
- Tamper-evident where possible

## 9. Evidence integrity

Evidence should be protected because auditors rely on it.

Controls:

- Hash evidence payloads.
- Store timestamp and scanner identity.
- Prevent editing of historical scan results.
- Keep policy version reference.
- Restrict evidence deletion.
- Log evidence access/download.

## 10. Compliance framework mapping

SCM controls can be mapped to:

| Framework | Example relevance |
|---|---|
| CIS Benchmarks | Technical hardening checks |
| ISO 27001 | Security governance and controls |
| PCI DSS | Payment environment security |
| NIST 800-53 | Security and privacy control catalog |
| NIST CSF | Identify/protect/detect/respond/recover mapping |
| SOX | Financial reporting control support |
| HIPAA | Healthcare data protection support |
| COBIT | IT governance alignment |

## 11. Example control mapping

| SCM Control | CIS | ISO 27001 | NIST |
|---|---|---|---|
| Disable root login | Linux benchmark SSH control | Access control | AC family |
| Enable audit logging | Audit/logging controls | Logging/monitoring | AU family |
| Enforce password length | Password policy | Identity/access | IA family |
| Disable Telnet | Network security | Secure communications | SC family |

Mapping depends on exact framework version. Do not hand-wave this during an audit unless you enjoy professional pain.

## 12. Security test checklist

- [ ] RBAC bypass attempts tested
- [ ] Object-level authorization tested
- [ ] Stored XSS tested in comments and evidence fields
- [ ] SQL injection tested in filters/search
- [ ] Secret masking verified
- [ ] Audit logs verified for write actions
- [ ] Session timeout verified
- [ ] CSRF protection tested if cookie auth used
- [ ] API rate limiting tested
- [ ] File upload validation tested
- [ ] Report download authorization tested
- [ ] Webhook signature validation tested

## 13. Data classification

| Data | Classification |
|---|---|
| Asset hostnames/IPs | Internal/confidential |
| Scan evidence | Confidential/highly sensitive |
| Credentials/secrets | Restricted |
| Audit logs | Confidential |
| Reports | Confidential |
| User emails/names | Internal/personal data depending jurisdiction |

## 14. Privacy considerations

- Store only required user data.
- Avoid collecting personal data in evidence where possible.
- Mask usernames in executive reports if not needed.
- Apply retention policies.
- Support data export/deletion where legally required.

## 15. Threat model summary

| Threat | Mitigation |
|---|---|
| Credential theft from scanner | Vault integration, masking, hardening, least privilege |
| Unauthorized exception approval | RBAC, MFA, segregation of duties, audit logs |
| Policy tampering | Versioning, approval workflow, immutable audit |
| Evidence manipulation | Hashing, immutability, restricted write access |
| API abuse | Auth, rate limiting, validation, logging |
| Compromised plugin | Code signing, review, sandboxing where possible |
| Sensitive report leakage | RBAC, expiring links, audit downloads |
