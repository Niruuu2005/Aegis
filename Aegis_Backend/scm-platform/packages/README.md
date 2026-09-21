# Packages

Reusable platform libraries live here.

| Folder | Responsibility |
|---|---|
| `shared-enums` | Shared technology/environment/severity enums for API validation |
| `risk-engine` | Risk scoring, SLA due dates, finding evaluation helpers |
| `scanner-plugins` | Fixture (and future live) scanner plugin contract |

Planned / not yet implemented: `shared-types`, `policy-engine`, `audit-lib`, `connector-sdk`.

Packages should not depend on application HTTP entry points. The scanner worker may share `crypto` helpers from the API package for credential decrypt and evidence hashing.
