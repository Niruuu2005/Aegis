# 04 - Data Model

## 1. Entity relationship overview

```text
User -> Role -> Permission
Asset -> AssetGroup
Policy -> PolicyVersion -> Control
PolicyMapping -> AssetGroup + PolicyVersion
ScanBatch -> ScanJob -> ScanResult
ScanResult -> Finding
Finding -> RemediationTask
Finding -> ExceptionRequest -> ExceptionApproval
Report -> ReportSchedule
AuditEvent -> Actor/Object/Action
```

## 2. Core entities

### 2.1 User

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| username | string | Unique |
| email | string | Unique |
| display_name | string | Human-readable name |
| status | enum | active, disabled, locked |
| auth_provider | enum | local, saml, oidc, ldap |
| created_at | datetime | Audit field |
| updated_at | datetime | Audit field |

### 2.2 Role

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| name | string | Example: Security Admin |
| description | text | Role purpose |
| is_system | boolean | Built-in roles cannot be deleted |

### 2.3 Permission

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| code | string | Example: policy.create |
| module | string | asset, policy, scan, report |
| description | text | Permission details |

## 3. Asset entities

### 3.1 Asset

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| hostname | string | Hostname |
| fqdn | string | Fully qualified domain name |
| ip_address | string | IPv4/IPv6 |
| technology_type | enum | linux, windows, oracle, network, cloud, etc. |
| os_version | string | Optional |
| environment | enum | prod, uat, dev, test, dr |
| criticality | enum | critical, high, medium, low |
| owner_user_id | UUID | Primary owner |
| owner_group_id | UUID | Owning team |
| status | enum | active, inactive, decommissioned |
| tags | json | Flexible metadata |
| source | enum | manual, csv, cmdb, api |
| last_seen_at | datetime | Last scan/import time |

### 3.2 AssetGroup

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| name | string | Unique |
| type | enum | static, dynamic |
| query | json | Dynamic matching rules |
| description | text | Group purpose |

### 3.3 AssetGroupMember

| Field | Type | Notes |
|---|---|---|
| asset_group_id | UUID | FK |
| asset_id | UUID | FK |
| added_at | datetime | Membership time |

## 4. Policy entities

### 4.1 Policy

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| name | string | Example: CIS Linux Baseline |
| technology_type | enum | Target technology |
| owner_user_id | UUID | Policy owner |
| status | enum | draft, active, retired |
| description | text | Policy purpose |

### 4.2 PolicyVersion

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| policy_id | UUID | FK |
| version_number | integer | Incremental |
| status | enum | draft, published, retired |
| effective_from | datetime | Validity start |
| published_by | UUID | User ID |
| published_at | datetime | Publish time |
| change_summary | text | What changed |

### 4.3 Control

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| policy_version_id | UUID | FK |
| control_code | string | Example: LNX-SSH-001 |
| title | string | Short control title |
| description | text | What is checked |
| severity | enum | critical, high, medium, low, info |
| expected_value | json | Expected configuration |
| check_logic | json/text | Rule expression or plugin reference |
| remediation | text | Fix instructions |
| rollback | text | Rollback guidance |
| references | json | CIS/NIST/PCI/etc mappings |
| enabled | boolean | Whether included in scans |

### 4.4 FrameworkMapping

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| control_id | UUID | FK |
| framework | string | CIS, ISO27001, PCI DSS, etc. |
| framework_control_id | string | External control ID |
| mapping_strength | enum | direct, partial, related |

## 5. Scan entities

### 5.1 ScanBatch

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| name | string | Optional scan name |
| triggered_by | UUID | User/system |
| trigger_type | enum | manual, scheduled, api |
| status | enum | queued, running, completed, failed, cancelled |
| started_at | datetime | Start time |
| completed_at | datetime | End time |
| summary | json | Counts and metrics |

### 5.2 ScanJob

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| scan_batch_id | UUID | FK |
| asset_id | UUID | FK |
| policy_version_id | UUID | FK |
| worker_id | string | Worker that processed job |
| status | enum | queued, running, completed, failed, timeout |
| retry_count | integer | Retry attempts |
| error_message | text | Error details |
| started_at | datetime | Start time |
| completed_at | datetime | End time |

### 5.3 ScanResult

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| scan_job_id | UUID | FK |
| control_id | UUID | FK |
| result | enum | pass, fail, not_applicable, error, skipped |
| expected_value | json | Copied from policy version |
| actual_value | json | Collected value |
| evidence | json/text | Evidence details |
| evidence_hash | string | Integrity check |
| collected_at | datetime | Collection time |

## 6. Finding entities

### 6.1 Finding

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| asset_id | UUID | FK |
| control_id | UUID | FK |
| policy_id | UUID | FK |
| status | enum | open, assigned, in_progress, exception_requested, exception_approved, fixed_pending_validation, closed, reopened, false_positive |
| severity | enum | critical, high, medium, low, info |
| risk_score | number | Calculated score |
| first_detected_at | datetime | Initial detection |
| last_detected_at | datetime | Last failed scan |
| closed_at | datetime | Closure time |
| owner_user_id | UUID | Assigned owner |
| sla_due_at | datetime | Due date |
| repeat_count | integer | Number of repeated detections |

### 6.2 RemediationTask

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| finding_id | UUID | FK |
| assignee_user_id | UUID | Assigned person |
| status | enum | open, in_progress, pending_validation, done, cancelled |
| due_date | datetime | SLA target |
| external_ticket_id | string | Ticketing link |
| comments | text | Work notes |

## 7. Exception entities

### 7.1 ExceptionRequest

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| finding_id | UUID | FK |
| requested_by | UUID | User ID |
| reason | text | Why exception is needed |
| business_justification | text | Business reason |
| compensating_control | text | Risk mitigation |
| valid_until | datetime | Expiry date |
| status | enum | requested, approved, rejected, expired, revoked |
| created_at | datetime | Request date |

### 7.2 ExceptionApproval

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| exception_request_id | UUID | FK |
| approver_user_id | UUID | Approver |
| decision | enum | approved, rejected, changes_requested |
| comments | text | Approval notes |
| decided_at | datetime | Decision time |

## 8. Reporting entities

### 8.1 Report

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| type | enum | compliance, risk, audit, exception, executive |
| format | enum | pdf, csv, xlsx, json |
| generated_by | UUID | User/system |
| file_location | string | Report file path/object key |
| filter_snapshot | json | Filters used |
| generated_at | datetime | Time |

### 8.2 ReportSchedule

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| report_type | enum | Report type |
| cron_expression | string | Schedule |
| recipients | json | Email recipients |
| filters | json | Report filters |
| enabled | boolean | Active flag |

## 9. Audit entity

### 9.1 AuditEvent

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| actor_user_id | UUID | User/system actor |
| action | string | Example: policy.publish |
| object_type | string | policy, asset, finding |
| object_id | UUID/string | Target object |
| before_value | json | Optional |
| after_value | json | Optional |
| ip_address | string | Actor source IP |
| user_agent | string | Client info |
| created_at | datetime | Event time |

## 10. Recommended indexes

- `asset(hostname)`
- `asset(ip_address)`
- `asset(environment, criticality)`
- `finding(status, severity)`
- `finding(asset_id, control_id)`
- `scan_job(scan_batch_id, status)`
- `scan_result(scan_job_id, result)`
- `audit_event(actor_user_id, created_at)`
- `audit_event(object_type, object_id)`

## 11. Data retention

| Data type | Suggested retention |
|---|---|
| Active findings | Until closure + 7 years if audit-driven |
| Scan evidence | 1-3 years depending audit needs |
| Audit logs | 7 years or per regulation |
| Reports | 7 years for formal audit reports |
| Decommissioned assets | Metadata retained, secrets removed |
| Failed scan logs | 90-180 days unless required |
