# AEGIS REST API Reference

The AEGIS Core API Server provides a RESTful interface over HTTP/JSON with JWT Bearer Token authorization.

Base URL: `http://localhost:8081/api/v1`

---

## 1. Authentication & MFA

### `POST /api/v1/auth/login`
Authenticates a user and issues an access token.
- **Request Body**:
  ```json
  {
    "username": "security.admin",
    "password": "ChangeMe123!"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "data": {
      "access_token": "eyJhbGciOi...",
      "token_type": "Bearer",
      "expires_in": 3600,
      "user": {
        "id": "00000000-0000-0000-0000-000000000001",
        "username": "security.admin",
        "display_name": "Security Administrator",
        "roles": ["Security Admin"],
        "permissions": ["*"]
      }
    },
    "meta": { "request_id": "uuid" }
  }
  ```

---

## 2. Configuration Drift Engine

### `GET /api/v1/drift`
Calculates and returns organization-wide baseline drift metrics.
- **Headers**: `Authorization: Bearer <token>`
- **Response (200 OK)**:
  ```json
  {
    "data": {
      "summary": {
        "total_monitored_assets": 1,
        "drifted_assets_count": 1,
        "compliant_assets_count": 0,
        "critical_drift_assets_count": 0,
        "system_drift_percentage": 100,
        "compliance_rate": 0,
        "drift_velocity_per_week": 1
      },
      "top_drifted_assets": [
        {
          "id": "uuid",
          "hostname": "test-host-exc",
          "environment": "dev",
          "criticality": "medium",
          "technology_type": "linux",
          "open_findings_count": "2",
          "critical_findings_count": "0",
          "drift_status": "DRIFTED"
        }
      ],
      "top_drifted_controls": [
        {
          "control_code": "EXP-01",
          "title": "Check SSH Port",
          "severity": "low",
          "drifted_instances": 1
        }
      ],
      "drift_history": [
        { "date": "2026-09-15", "drift_score": 95 }
      ]
    },
    "meta": { "request_id": "uuid" }
  }
  ```

### `GET /api/v1/assets/:id/drift`
Returns detailed configuration drift and baseline deviation diff for a specific asset.
- **Headers**: `Authorization: Bearer <token>`
- **Response (200 OK)**:
  ```json
  {
    "data": {
      "asset": { "id": "uuid", "hostname": "test-host-exc" },
      "drift_posture": {
        "drift_score": 50,
        "open_drift_count": 2,
        "critical_drift_count": 0
      },
      "drifted_controls": [
        {
          "finding_id": "uuid",
          "control_code": "EXP-01",
          "title": "Check SSH Port",
          "severity": "low",
          "expected_state": { "port": 22 },
          "current_state": { "port": 2222 },
          "remediation_snippet": "sed -i 's/Port 2222/Port 22/' /etc/ssh/sshd_config"
        }
      ]
    },
    "meta": { "request_id": "uuid" }
  }
  ```

---

## 3. Multi-Framework Compliance Matrix

### `GET /api/v1/compliance/matrix`
Returns the crosswalk compliance posture mapped against CIS, NIST SP 800-53, PCI-DSS, and ISO 27001.
- **Headers**: `Authorization: Bearer <token>`
- **Response (200 OK)**:
  ```json
  {
    "data": {
      "timestamp": "2026-09-21T04:25:00.000Z",
      "frameworks": [
        {
          "name": "CIS",
          "version": "v8",
          "total_controls": 8,
          "passed_controls": 8,
          "failed_controls": 0,
          "compliance_percentage": 100,
          "controls": [
            {
              "control_id": "uuid",
              "framework_control_id": "5.2.8",
              "control_code": "CIS-LNX-SSH-01",
              "title": "SSH Disable Root Login",
              "severity": "critical",
              "mapping_strength": "direct",
              "status": "compliant"
            }
          ]
        },
        {
          "name": "NIST",
          "version": "SP 800-53 Rev 5",
          "total_controls": 8,
          "passed_controls": 8,
          "failed_controls": 0,
          "compliance_percentage": 100
        }
      ]
    },
    "meta": { "request_id": "uuid" }
  }
  ```

---

## 4. Push Remediation Engine

### `GET /api/v1/findings/:id/remediation-script`
Generates ready-to-execute Ansible Playbooks, Shell scripts, and PowerShell scripts for a finding.
- **Headers**: `Authorization: Bearer <token>`
- **Response (200 OK)**:
  ```json
  {
    "data": {
      "finding_id": "uuid",
      "control_code": "CIS-LNX-SSH-01",
      "ansible_playbook": "---\n- name: ARCON SCM Automated Remediation\n  hosts: test-host\n  tasks: ...",
      "shell_script": "#!/usr/bin/env bash\nset -euo pipefail\n...",
      "powershell_script": "# PowerShell Remediation\n..."
    },
    "meta": { "request_id": "uuid" }
  }
  ```

### `POST /api/v1/findings/:id/remediate`
Dispatches automated remediation playbook against the target asset.
- **Headers**: `Authorization: Bearer <token>`
- **Request Body**:
  ```json
  {
    "dry_run": false
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "data": {
      "success": true,
      "dry_run": false,
      "message": "Remediation executed successfully",
      "status": "fixed_pending_validation",
      "logs": "[REMEDIATION DISPATCH] Target: test-host-exc (linux)\nExecution Return Code: 0"
    },
    "meta": { "request_id": "uuid" }
  }
  ```

### `POST /api/v1/findings/bulk-remediate`
Executes push remediations across multiple findings simultaneously.
- **Headers**: `Authorization: Bearer <token>`
- **Request Body**:
  ```json
  {
    "finding_ids": ["uuid1", "uuid2"]
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "data": {
      "remediated_count": 2,
      "results": [...]
    },
    "meta": { "request_id": "uuid" }
  }
  ```
