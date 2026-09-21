# AEGIS Database Schema & Migration Guide

AEGIS utilizes **PostgreSQL (v16)** as its primary relational datastore, with strong foreign key integrity, JSONB support for flexible telemetry evidence, and sequential migrations.

---

## 1. Relational Entity-Relationship Model

```
       +------------------+             +----------------------+
       |     policies     | 1 ------- * |   policy_versions    |
       +------------------+             +----------+-----------+
                                                   | 1
                                                   |
                                                   *
       +------------------+             +----------------------+
       |framework_mappings| * ------- 1 |       controls       |
       +------------------+             +----------+-----------+
                                                   | 1
                                                   |
                                                   *
       +------------------+             +----------------------+
       |      assets      | 1 ------- * |       findings       |
       +------------------+             +----------+-----------+
                                                   | 1
                                                   |
                                                   *
                                        +----------------------+
                                        |  exception_requests  |
                                        +----------+-----------+
                                                   | 1
                                                   |
                                                   *
                                        +----------------------+
                                        | exception_approvals  |
                                        +----------------------+
```

---

## 2. Core Tables

### `policies` & `policy_versions`
- Defines security benchmarks (e.g. `CIS Linux Server Benchmark L1/L2`, `CIS Microsoft Windows Server`).
- Supports immutable versioning: drafts, published policies, change summaries, and effective dates.

### `controls`
- Defines individual compliance rules within a policy version.
- Contains `control_code`, `title`, `description`, `severity`, `expected_value` (JSONB), `check_logic` (JSONB), `remediation` (string/shell), `rollback`, and `enabled`.

### `framework_mappings`
- High-performance crosswalk table linking technical controls to industry compliance standards.
- Columns:
  - `id`: UUID primary key
  - `control_id`: Foreign key to `controls.id`
  - `framework`: e.g. `'CIS'`, `'NIST'`, `'PCI-DSS'`, `'ISO27001'`, `'HIPAA'`
  - `framework_version`: e.g. `'v8'`, `'SP 800-53 Rev 5'`, `'v4.0'`, `'2022'`
  - `framework_control_id`: e.g. `'5.2.8'`, `'AC-3'`, `'CM-6'`, `'A.8.9'`
  - `mapping_strength`: `'direct' | 'partial' | 'related'`

### `findings`
- Discrepancy instances discovered during scanning.
- Tracks `asset_id`, `control_id`, `policy_id`, `severity`, `status` (`open`, `assigned`, `in_remediation`, `fixed_pending_validation`, `exception_approved`, `closed`), and `sla_due_at`.

### `exception_requests` & `exception_approvals`
- Operational risk acceptance workflow with Segregation of Duties (SoD).
- Tracks business justification, compensating controls, valid until date, and approval decisions.

### `audit_events`
- Append-only tamper-evident audit trail capturing actor, action, object type, before/after values, IP address, user agent, and request ID.

---

## 3. Migration Sequence

Migrations are located in `deployments/database/migrations/`:

| Migration File | Description |
| :--- | :--- |
| `0001_initial_schema.sql` | Core schemas: assets, policies, controls, scans, findings, exceptions, audit logs. |
| `0002_seed_reference_data.sql` | Reference taxonomies: severities, statuses, asset types. |
| `0003_seed_users.sql` | Default RBAC personas: `security.admin`, `asset.owner`, `risk.approver`, `auditor`. |
| `0004_seed_linux_controls.sql` | Initial baseline controls. |
| `0005_scan_runtime.sql` | Queue and runtime state tracking for worker daemons. |
| `0006_p1_lab_assets.sql` | Seeded test assets and groups. |
| `0007_p1_mfa_sso.sql` | TOTP MFA secrets and lab SSO integration schema. |
| `0008_p1_report_schedule_runtime.sql` | Cron-driven scheduled reports. |
| `0009_p1_honesty_gaps.sql` | Enhanced constraint enforcement. |
| `0010_asset_unique_hostname.sql` | Hostname uniqueness constraint across environments. |
| `0011_idempotency_keys.sql` | Idempotent transaction and API mutation support. |
| `0012_policy_mappings.sql` | Base framework mapping schema and constraints. |
| `0013_arcon_benchmark_libraries.sql` | **ARCON SCM Enterprise Benchmark Libraries**: Complete CIS Linux L1/L2, Windows Server, and Database benchmarks with 26 framework mappings. |
