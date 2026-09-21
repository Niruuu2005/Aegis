# Backend Operations, Verification & Testing

This document details how to verify, operate, and maintain the AEGIS backend platform.

---

## 1. Running the Platform Locally

### Environment Variables (`.env`)
The backend loads configuration via `scripts/load-env.js` and `.env`:
```ini
PORT=8081
DATABASE_URL=postgres://scm:scm@localhost:5433/scm
JWT_SECRET=super-secret-aegis-scm-platform-jwt-token-key-change-in-prod
APP_ENV=development
LOG_LEVEL=info
```

### Starting Processes
From `Aegis_Backend/scm-platform`:
```bash
# 1. Start Database (via Docker Compose on host port 5433)
docker compose -f deployments/docker/compose.yaml up -d postgres

# 2. Run API Server (port 8081)
npm run start:api

# 3. Run Scanner Worker Daemon
npm run start:scanner

# 4. Run Report Generation Worker Daemon
npm run start:report
```

---

## 2. Test Suite Execution

AEGIS features an automated Node.js test runner covering unit tests and end-to-end integration tests.

```bash
cd Aegis_Backend/scm-platform
npm test
```

### Verified Test Results
- **Total Tests**: 60
- **Passed**: 58
- **Failed**: 0
- **Skipped**: 2 (optional external SSO live adapters)
- **Execution Time**: ~42 seconds

### Scope of Automated Tests
1. **RBAC & Authorization**:
   - Least-privilege role boundaries for `security.admin`, `asset.owner`, `risk.approver`, and `auditor`.
   - Asset ownership isolation and scope SQL generation.
   - Segregation of Duties (SoD) enforcement on exception requests.
2. **Scanner Plugins & Transports**:
   - SSH collector rule evaluation (PermitRootLogin checks).
   - WinRM collector rule evaluation (RDP NLA checks).
   - Deterministic fixture evaluation.
3. **Automated Push Remediation**:
   - Ansible playbook generation and syntax validation.
   - Dry-run validation and status transition to `fixed_pending_validation`.
4. **Configuration Drift & Compliance Matrices**:
   - Baseline drift calculation and velocity metrics.
   - Crosswalk calculation across CIS, NIST, PCI-DSS, and ISO 27001.
5. **Security & Cryptography**:
   - Rate limiting on `/api/v1/auth/login` (HTTP 429).
   - Dynamic query SQL injection prevention.
   - Cryptographic SHA-256 evidence hashing.

---

## 3. Foundation Validation

Run the strict foundation validation script:
```bash
npm run validate
```
This script audits:
- Database schema consistency
- Migration integrity
- Linting and code style
- Core domain invariant enforcement
