# Apps

Application entry points live here.

| Folder | Responsibility |
|---|---|
| `web-ui` | Dashboard, inventory, policy, scan, finding, exception, report, and admin UI |
| `api-server` | REST API, auth enforcement, domain services, validation, audit middleware |
| `scanner-worker` | Queue consumer for scan jobs and plugin execution |
| `report-worker` | Report rendering and scheduled report generation |
| `integration-worker` | CMDB, ticketing, SIEM, notification, and vault/PAM connector jobs |

Keep app-specific code here. Shared business logic belongs in `packages/`.
