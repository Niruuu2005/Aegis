# Backend documentation-alignment fixes

## Purpose

This plan reconciles the implemented API server with `docs/api/openapi.yaml` and the API-design and QA documentation pack. It is based on a static audit; rerun the automated suite after Node.js, npm, and the database test environment are available.

## Priority 0 — restore documented behaviour

### 1. Implement policy mappings

**Gap:** `POST /api/v1/policy-mappings` is documented but not implemented or described in OpenAPI.

**Fix:**

- Add a migration and store methods for policy-version-to-asset-group mappings, including an `enabled` flag.
- Add `POST /api/v1/policy-mappings`, protected by the appropriate policy-management permission.
- Validate that the policy version and asset group exist and return `404` when either does not.
- Return `201` with the standard `{ data, meta }` envelope and audit the write.
- Add its request/response/error definitions to OpenAPI.

**Verification:** a permitted caller can create a mapping; invalid references return `404`; an unprivileged caller receives `403`; the audit record is written.

### 2. Make documented list filters work

**Assets:** implement the documented `tag` filter in `GET /assets` (for example, JSONB containment against `tags`).

**Findings:** implement the documented `owner`, `asset`, `environment`, and `due_before` filters. Either retain `asset_id` and `control_id` as documented extensions or remove them from the public API.

**Validation:** reject malformed pagination values, UUID filters, enum filters, and timestamps with `400 VALIDATION_ERROR`; do not silently ignore them or emit `NaN` in pagination metadata.

**Verification:** parameterized tests prove each filter narrows results and invalid values return the standard error envelope.

### 3. Complete the documented asset-detail response

**Gap:** the asset-detail documentation promises latest scan status, compliance score, and an open-findings summary; the current store query returns the asset row only.

**Fix:** extend `getAsset` (or introduce an asset-detail projection) to include those fields, define them in the `Asset`/asset-detail schema, and test populated and no-scan cases.

**Verification:** `GET /assets/{asset_id}` returns all documented fields with stable types and does not leak data outside object-level access rules.

## Priority 1 — contract correctness and error handling

### 4. Reconcile the report-create request contract

Choose one contract and apply it everywhere:

- **Recommended:** keep the implementation default of `format: csv`, remove `format` from OpenAPI's required list, and document the default; or
- require `format` in the handler and return `400 VALIDATION_ERROR` when absent.

Add tests for omitted, supported, and unsupported formats.

### 5. Correct the ticket path parameter

Rename OpenAPI's `/findings/{findingId}/ticket` placeholder to `/findings/{finding_id}/ticket` (or rename the referenced parameter). Path-template variable names and declared path parameter names must match exactly.

### 6. Enforce QA error requirements

- Add a unique business key for assets, or explicitly define an allowed duplicate identity model. If hostname is the key, add a unique constraint and translate duplicate-key errors to `409 CONFLICT`.
- Make CMDB import return a row-by-row result containing successful rows and validation failures. A bad row must not become an unhandled `500`.
- Ensure unsupported/malformed filters return `400`, as required by QA.

### 7. Add idempotency for integration writes

For CMDB import and finding-ticket creation:

- accept an `Idempotency-Key` request header;
- persist the key, operation, actor, request fingerprint, and completed response;
- return the original response for a matching retry;
- return `409` when the same key is reused with a different request body;
- document header semantics and retention period in OpenAPI.

## Priority 2 — publish the real API surface

OpenAPI must include every supported public endpoint, or the server must stop exposing endpoints intended to remain private. Document schemas, permissions/security requirements, status codes, request bodies, response envelopes, and errors for:

- scan schedules;
- asset scan credentials (explicitly document that secrets are write-only and never returned);
- finding summary and comments;
- report listing;
- exception review;
- control listing, update, and deletion;
- user listing.

Conversely, remove unused OpenAPI schemas and endpoint descriptions if those capabilities are not part of the released API.

## Test and release gates

- Add an automated OpenAPI-to-route contract test that fails for undocumented routes, documented-but-missing routes, method mismatches, invalid path parameters, and response-status mismatches.
- Add integration coverage for all documented endpoints, successful and error flows, RBAC, object-level authorization, pagination, and response envelopes.
- Add negative tests for malformed JSON, oversized bodies, invalid filters, invalid UUIDs, duplicate assets, CMDB row errors, and idempotency retries.
- Validate the OpenAPI document with an OpenAPI 3.1 validator in CI.
- Run `npm test` against migrated PostgreSQL, then record the results and environment in the release evidence.

## Suggested completion order

### Immediate triage

- **Defect #2 — UUID-triggered 500 responses:** this is the broadest and lowest-cost fix. Add a single guard in the shared ID-parsing path so malformed UUID path parameters consistently return `400 VALIDATION_ERROR`, rather than reaching database queries and producing `500`. Apply and test this guard across all affected endpoints (currently estimated at 17).
- **Defect #1 — missing seed row:** correct the missing seed record and add a migration/seed verification test so fresh environments reliably contain the documented reference data.
- **Defects #5, #6, and #7:** prioritize these next because they are most likely to break clients implemented from the documentation. Treat Defect #6 as release-significant because it also affects audit evidence.
- **Defects #3 and #4:** first decide the intended public contract, then align implementation and documentation. For Defect #4, rejecting an unsupported parameter with `400 VALIDATION_ERROR` is safer than silently ignoring it.

### Delivery sequence

1. Fix UUID validation and the missing seed row; add regression tests.
2. Resolve Defects #5, #6, and #7, including their client-facing OpenAPI schemas and audit assertions.
3. Decide and reconcile Defects #3 and #4; reject unsupported parameters unless they are intentionally implemented.
4. Fix policy mappings, path-parameter validity, and report-format contract.
5. Implement filters and strict query validation.
6. Add asset-detail projection, duplicate handling, CMDB row errors, and idempotency.
7. Publish missing endpoints in OpenAPI and add contract tests.
8. Run the full suite and resolve any runtime failures before release.
