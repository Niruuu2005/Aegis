# Frontend State & Services Integration

This document outlines how the AEGIS frontend coordinates state management, authentication persistence, and API networking.

---

## 1. Authentication & Context Architecture

The frontend state lifecycle is governed by three primary React contexts:

```
+-------------------------------------------------------------------------+
|                              ThemeProvider                              |
|  - Injects dark theme tokens and documentElement attributes             |
+------------------------------------+------------------------------------+
                                     |
+------------------------------------+------------------------------------+
|                              ToastProvider                              |
|  - Emits global success, warning, and error notifications               |
+------------------------------------+------------------------------------+
                                     |
+------------------------------------+------------------------------------+
|                              AuthProvider                               |
|  - Tracks currentUser, JWT access_token, and active roles               |
|  - Provides login(), logout(), and switchRole()                         |
|  - Persists session in localStorage                                     |
+------------------------------------+------------------------------------+
                                     |
                                     v
                       Application Route Tree (App.tsx)
```

---

## 2. API Service Layer (`src/services/api.ts`)

All network communication with the backend is abstracted inside `src/services/api.ts`:

- **Dynamic Base URL**: Reads `VITE_API_BASE_URL` from `.env` or `.env.local` (defaulting to `http://localhost:8081/api/v1`).
- **Bearer Token Injection**: Automatically attaches `Authorization: Bearer <token>` from the active session.
- **Error Handling**: Converts HTTP error codes (401, 403, 429) into typed client exceptions.
- **ARCON SCM Integration Methods**:
  - `getComplianceMatrix()`: Fetches multi-framework crosswalk scores and control states.
  - `getSystemDrift()`: Fetches organization-wide baseline drift metrics and history.
  - `getAssetDrift(assetId)`: Fetches granular expected vs current diff for a single endpoint.
  - `getRemediationScript(findingId)`: Retrieves Ansible, Bash, and PowerShell playbooks.
  - `executeRemediation(findingId, dryRun)`: Dispatches automated push remediation.
  - `bulkRemediateFindings(findingIds)`: Dispatches bulk remediation for full asset realignment.
