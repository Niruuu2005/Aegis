# Scripts

| Script | Purpose |
|---|---|
| `validate-foundation.mjs` | Required files + OpenAPI/schema markers + `npm test` |
| `demo-loop.mjs` | End-to-end P0 proof: login → scan → SoD exception → expiry → report |

```bash
npm run validate
npm run demo:loop
# or against Compose API:
DEMO_BASE_URL=http://127.0.0.1:8080 npm run demo:loop
```

Rules:

- Scripts must be idempotent where practical.
- Scripts must not print secrets.
- Production scripts must support dry-run where possible.
- Destructive cleanup scripts require explicit approval and clear target validation.
