# 05 - API Design

## 1. API principles

- Use REST/JSON for standard operations.
- Use versioned endpoints: `/api/v1`.
- Use OAuth2/OIDC bearer tokens or session-based auth behind SSO.
- Enforce RBAC on every endpoint.
- Return consistent error structures.
- Never return secrets in API responses.
- Include pagination for list APIs.
- Include audit logging for all write operations.

## 2. Standard response format

### Success

```json
{
  "data": {},
  "meta": {
    "request_id": "req-123",
    "timestamp": "2026-06-04T10:30:00Z"
  }
}
```

### Error

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "hostname is required",
    "details": [
      {"field": "hostname", "issue": "required"}
    ]
  },
  "meta": {
    "request_id": "req-123"
  }
}
```

## 3. Authentication

### POST `/api/v1/auth/login`

For local authentication only, if enabled.

Request:

```json
{
  "username": "security.admin",
  "password": "********"
}
```

Response:

```json
{
  "data": {
    "access_token": "jwt-token",
    "expires_in": 3600
  }
}
```

## 4. Asset APIs

### GET `/api/v1/assets`

Query parameters:

- `page`
- `limit`
- `technology_type`
- `environment`
- `criticality`
- `status`
- `owner_id`
- `tag`

Response:

```json
{
  "data": [
    {
      "id": "asset-uuid",
      "hostname": "prod-linux-01",
      "ip_address": "10.10.1.20",
      "technology_type": "linux",
      "environment": "prod",
      "criticality": "critical",
      "status": "active"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 1000
  }
}
```

### POST `/api/v1/assets`

Request:

```json
{
  "hostname": "prod-linux-01",
  "fqdn": "prod-linux-01.example.com",
  "ip_address": "10.10.1.20",
  "technology_type": "linux",
  "environment": "prod",
  "criticality": "critical",
  "owner_user_id": "user-uuid",
  "tags": {"pci": true, "region": "india"}
}
```

### GET `/api/v1/assets/{asset_id}`

Returns asset details, latest scan status, compliance score, and open findings summary.

### PATCH `/api/v1/assets/{asset_id}`

Updates asset metadata.

### DELETE `/api/v1/assets/{asset_id}`

Soft-decommissions asset. Do not hard-delete audited history. Deleting audit history is how people end up in very serious meetings.

## 5. Policy APIs

### GET `/api/v1/policies`

Returns policies filtered by technology type and status.

### POST `/api/v1/policies`

Creates policy draft.

```json
{
  "name": "Linux Production Hardening Baseline",
  "technology_type": "linux",
  "description": "Baseline for production Linux servers"
}
```

### POST `/api/v1/policies/{policy_id}/versions`

Creates a new policy version.

### POST `/api/v1/policy-versions/{version_id}/controls`

Adds control to policy version.

```json
{
  "control_code": "LNX-SSH-001",
  "title": "Disable SSH root login",
  "severity": "critical",
  "expected_value": {"PermitRootLogin": "no"},
  "check_logic": {
    "plugin": "linux.sshd_config",
    "parameter": "PermitRootLogin",
    "operator": "equals",
    "value": "no"
  },
  "remediation": "Edit /etc/ssh/sshd_config and set PermitRootLogin no, then restart sshd."
}
```

### POST `/api/v1/policy-versions/{version_id}/publish`

Publishes policy version.

## 6. Policy mapping APIs

### POST `/api/v1/policy-mappings`

Maps policy version to asset group.

```json
{
  "policy_version_id": "policy-version-uuid",
  "asset_group_id": "asset-group-uuid",
  "enabled": true
}
```

## 7. Scan APIs

### POST `/api/v1/scans`

Starts manual scan.

```json
{
  "name": "Weekly production Linux scan",
  "asset_group_id": "group-uuid",
  "policy_version_id": "policy-version-uuid",
  "priority": "normal"
}
```

Response:

```json
{
  "data": {
    "scan_batch_id": "scan-batch-uuid",
    "status": "queued"
  }
}
```

### GET `/api/v1/scans/{scan_batch_id}`

Returns scan batch status and summary.

### GET `/api/v1/scans/{scan_batch_id}/jobs`

Returns asset-level scan jobs.

### GET `/api/v1/scan-jobs/{scan_job_id}/results`

Returns control-level results.

### POST `/api/v1/scans/{scan_batch_id}/cancel`

Cancels queued/running scan where supported.

## 8. Finding APIs

### GET `/api/v1/findings`

Filters:

- status
- severity
- owner
- asset
- policy
- environment
- due_before
- exception_status

### GET `/api/v1/findings/{finding_id}`

Returns finding details, history, evidence, comments, and remediation.

### PATCH `/api/v1/findings/{finding_id}`

Updates assignment/status/comment.

```json
{
  "status": "in_progress",
  "owner_user_id": "user-uuid",
  "comment": "Fix planned in weekend change window."
}
```

### POST `/api/v1/findings/{finding_id}/revalidate`

Runs targeted rescan for one finding.

## 9. Exception APIs

### POST `/api/v1/findings/{finding_id}/exceptions`

Request exception.

```json
{
  "reason": "Legacy application dependency",
  "business_justification": "Upgrade planned next release cycle",
  "compensating_control": "Access restricted through firewall and PAM approval",
  "valid_until": "2026-08-31T23:59:59Z"
}
```

### POST `/api/v1/exceptions/{exception_id}/approve`

Approve exception.

```json
{
  "decision": "approved",
  "comments": "Approved for 60 days only."
}
```

### POST `/api/v1/exceptions/{exception_id}/reject`

Reject exception.

### POST `/api/v1/exceptions/{exception_id}/revoke`

Revoke active exception.

## 10. Report APIs

### POST `/api/v1/reports`

Generate report.

```json
{
  "type": "compliance",
  "format": "pdf",
  "filters": {
    "environment": "prod",
    "policy_id": "policy-uuid"
  }
}
```

### GET `/api/v1/reports/{report_id}`

Returns report metadata and download link if ready.

### POST `/api/v1/report-schedules`

Creates scheduled report.

## 11. Audit APIs

### GET `/api/v1/audit-events`

Filters:

- actor_user_id
- action
- object_type
- object_id
- from
- to

## 12. Webhooks

### Events

- `finding.created`
- `finding.updated`
- `finding.closed`
- `exception.requested`
- `exception.approved`
- `scan.completed`
- `scan.failed`
- `policy.published`

### Webhook payload

```json
{
  "event_type": "finding.created",
  "event_id": "evt-uuid",
  "occurred_at": "2026-06-04T10:30:00Z",
  "data": {
    "finding_id": "finding-uuid",
    "asset_id": "asset-uuid",
    "severity": "critical"
  }
}
```

## 13. API security

- Require TLS.
- Use short-lived tokens.
- Validate all input.
- Rate-limit login and bulk endpoints.
- Enforce object-level permissions.
- Log all write operations.
- Mask secrets and sensitive evidence.
- Use idempotency keys for bulk import and ticket creation.
