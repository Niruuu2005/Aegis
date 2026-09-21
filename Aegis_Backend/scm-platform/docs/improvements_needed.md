# Improvements backlog (P2+ only)

P0 fixture MVP and P1 enterprise **lab** stack are implemented. Items below are **post-P1** (real vendors / scale / formal assurance).

## Scanner & evidence

- Swap lab vault adapter for HashiCorp Vault / Azure Key Vault
- Harden WinRM (Kerberos, cert auth) and expand CIS check coverage
- Evidence retention policies and object storage backends

## IAM & governance

- Production IdP (Entra ID / Okta) replacing lab OIDC adapter
- Hardware-backed MFA / Conditional Access instead of seeded TOTP
- Fine-grained audit export beyond JSONL SIEM files

## Integrations

- ServiceNow/CMDB API sync (replace CSV upsert)
- Jira/ServiceNow ticketing (replace `LAB-NNNN` stub)
- Sentinel/Splunk connectors (replace file/webhook lab SIEM)

## Product UX

- Finding detail deep-links from dashboard widgets for Asset Owners
- Pagination controls on all list pages
- Keyboard focus traps on modals (a11y)
- Playwright browser happy-path (optional; API `demo-loop` already covers workflow)

## Scale & ops

- Query performance for 10k+ assets
- Redis-backed distributed rate limits (in-memory today)
- Formal backup/DR drills and alerting
- SLA breach email cadence

## Hygiene

- Split `app.js` / `store.js` into route modules
- Single source of truth for seed password hashes
