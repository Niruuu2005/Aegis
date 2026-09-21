# Sprint 8 - Asset Inventory MVP

## Goal

Create and manage assets with ownership fields, tags, list/detail UI, edit workflow, and decommission support.

## Delivered

- Static web UI served by the API server.
- Inventory list with environment and status filters.
- Asset detail/create/edit form.
- Tag editing through JSON.
- Decommission action.
- Login support for protected-route testing.
- Audit activity panel.
- API-backed asset create, list, read, update, and decommission flows.

## UI entry point

Start the API server and open:

```text
http://127.0.0.1:8080/
```

## Acceptance criteria status

| Acceptance criteria | Status |
|---|---|
| Users can create assets | Done |
| Users can edit assets | Done |
| Users can view asset list and details | Done |
| Users can decommission assets | Done |
| Ownership fields exist | Done |
| Tags exist | Done |

## Remaining hardening

- Persist assets in PostgreSQL.
- Replace JSON tag editing with structured tag controls.
- Add owner lookup against users/groups.
- Add bulk import.
- Add dynamic asset groups in Sprint 9.
- Add object-level authorization by owner/team.
