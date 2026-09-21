# Scanner Plugins

Scanner plugin categories live here. Implementations are under `packages/scanner-plugins/`.

| Plugin | Mode | Notes |
|---|---|---|
| `fixture-linux` | `SCANNER_MODE=fixture` (CI default) | Deterministic hostname fixtures |
| `ssh-linux` | `SCANNER_MODE=live` | SSH2 allowlisted commands; injectable `transport` for unit tests |
| `winrm-windows` | `SCANNER_MODE=live` | WinRM-style checks; injectable `transport` for unit tests |

In fixture mode, live plugins without an injected transport are remapped to `fixture-linux`.

Each plugin should implement:

```text
metadata()
validate_config()
connect()
collect(control)
evaluate(control, evidence)
disconnect()
```

Plugin rules:

- Mask secrets in logs (`maskSecrets`).
- Use timeouts.
- Return deterministic pass/fail/error/not-applicable/skipped states.
- Capture evidence for completed controls.
- Keep technology-specific behavior isolated.
- Add pass, fail, not-applicable, error, timeout, and evidence tests.
- Resolve credentials only via `packages/integrations/vault` (lab file or DB AES-GCM).
