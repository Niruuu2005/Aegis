# AEGIS SCM — Phase 1 Technical Report
## Fleet Discovery, Remote Connectivity, Security Perimeter & JIT Privilege Elevation

> **Document Classification:** Engineering Architecture & Operational Technical Report  
> **Component:** `@aegis/cli` (`backend/apps/aegis-cli`)  
> **Target Platform:** Aegis Security Configuration Management (SCM) Microservices  
> **Status:** Phase 1a/1b/1c documented; supplied PR summary reports 128/128 tests passing across 21 suites

---

### Executive Summary

In Phase 1 of the Aegis SCM Operator Interface initiative, we designed and implemented a production-grade interactive Command Line Interface (`@aegis/cli`) that provides SecOps engineers and compliance auditors with seamless, cryptographically attested access to remote fleet infrastructure. 

The primary technical objective was to replace cumbersome manual SSH procedures with a **zero-trust, policy-governed interactive shell** that:
1. **Discovers and categorizes fleet assets** across heterogeneous environments (Linux, Windows, DB, Kubernetes) via the centralized API Gateway.
2. **Exposes real-time system configuration snapshots and compliance posture** prior to connection establishment.
3. **Enforces ephemeral credential resolution** through HashiCorp Vault abstractions with mandatory memory-zeroing protocols upon disconnect.
4. **Secures interactive shell access** (`aegis@<hostname>:~$ `) while strictly guaranteeing a **Zero-Mutation Read-Only Invariant** by blocking file mutation, permission alteration, deletion, direct root login, and unmanaged privilege-escalation operations.
5. **Provides policy-controlled Just-In-Time (JIT) root elevation (Phase 1c)** through the managed `elevate` command. Elevation requires a business justification, Policy Service approval, ephemeral Vault-backed root credentials, auditable activation, and explicit demotion via `drop`/session exit.
6. **Orchestrates automated microservices-driven SCM audits** (`assessment-service`, `policy-service`, `finding-service`, `collector`, `audit-service`) directly from the interactive workbench.

---

### Table of Contents

1. [Architecture & System Topology](#1-architecture--system-topology)
2. [End-to-End Operational Lifecycle (Phase 1a)](#2-end-to-end-operational-lifecycle-phase-1a)
   - [Stage 1: Fleet Discovery & Interactive Search](#stage-1-fleet-discovery--interactive-search)
   - [Stage 2: System Configuration & Security Posture Snapshot](#stage-2-system-configuration--security-posture-snapshot)
   - [Stage 3: Authorization Gate & Vault Handshake](#stage-3-authorization-gate--vault-handshake)
   - [Stage 4: Live Device Shell & SCM Workbench](#stage-4-live-device-shell--scm-workbench)
3. [Phase 1c: JIT Privilege Elevation Workflow](#3-phase-1c-jit-privilege-elevation-workflow)
4. [Terminal Stream & Transport Engineering (Phase 1b)](#4-terminal-stream--transport-engineering-phase-1b)
5. [Strict SCM Security Perimeter: The 4 Denied Rights](#5-strict-scm-security-perimeter-the-4-denied-rights)
6. [Microservices Inspection Pipeline Integration](#6-microservices-inspection-pipeline-integration)
7. [Memory Zeroing & Cryptographic Hygiene Protocols](#7-memory-zeroing--cryptographic-hygiene-protocols)
8. [Verification, Test Suites & Qualification Matrix](#8-verification-test-suites--qualification-matrix)
9. [Consistency Review & Documentation Corrections](#9-consistency-review--documentation-corrections)

---

### 1. Architecture & System Topology

The CLI utility resides at `backend/apps/aegis-cli` and operates as an intelligent client interacting with the microservices control plane and the distributed target fleet:

![Figure 1.1: Aegis SCM Phase 1 Interactive Operator Interface Architecture, Security Perimeter & JIT Elevation Flow](diagrams/aegis-phase1-cli-flow.jpg)
*Figure 1.1: Aegis SCM Phase 1 Interactive Operator Interface Architecture, Security Perimeter & JIT Elevation Flow.*

![Figure 1.2: Aegis SCM Control Plane Microservice Topology and Distributed Target Plane](diagrams/aegis-control-plane-topology.png)
*Figure 1.2: Aegis SCM Control Plane Microservice Topology and Distributed Target Plane.*

---

### 2. End-to-End Operational Lifecycle (Phase 1a)

The tool implements a deterministic four-stage state machine that guides the user from discovery to active inspection.

![Figure 2.1: Deterministic 4-Stage Operational Lifecycle and JIT Elevation State Machine](diagrams/aegis-operational-lifecycle-statemachine.png)
*Figure 2.1: Deterministic 4-Stage Operational Lifecycle and JIT Elevation State Machine.*

#### Stage 1: Fleet Discovery & Interactive Search
- **Implementation File:** [`backend/apps/aegis-cli/src/ui/selector.js`](file:///d:/Aegis%20SCM/backend/apps/aegis-cli/src/ui/selector.js) & [`gatewayClient.js`](file:///d:/Aegis%20SCM/backend/apps/aegis-cli/src/client/gatewayClient.js)
- **Technical Operation:**
  1. The CLI issues a non-blocking `GET /api/v1/assets` request to the API Gateway.
  2. If the API Gateway or local container daemon is offline, it activates the fallback fleet registry (`FALLBACK_ASSETS`) providing instant deterministic access to local lab targets (`aegis-lab-linux`).
  3. Displays a formatted ASCII table listing asset hostnames, IP addresses, ports, operating systems, environments (`prod`, `staging`, `lab`), criticality tiers (`tier_1`, `tier_2`), and current compliance posture.
  4. Supports real-time text-based fuzzy filtering (e.g. typing `linux`, `prod`, or `10.0`) and direct numeric selection.

#### Stage 2: System Configuration & Security Posture Snapshot
- **Implementation File:** [`backend/apps/aegis-cli/src/ui/formatter.js`](file:///d:/Aegis%20SCM/backend/apps/aegis-cli/src/ui/formatter.js)
- **Technical Operation:**
  1. Once an asset is selected, the CLI queries `finding-service` for active drift metrics (`GET /api/v1/drift/:id`) and security vulnerabilities (`GET /api/v1/findings?assetId=:id`).
  2. Renders an executive snapshot card detailing:
     - **Host Details:** Hostname, IP, target SSH port, network zone.
     - **Environment & Tier:** Operating system kernel, criticality level, Vault reference (`vault://linux/lab/ssh-key`).
     - **Security Baseline:** Assigned CIS benchmark policy, current compliance score (e.g. `78.5%`), drift velocity (e.g. `+1.5% / week`), and active unreconciled drift properties.

```text
══════════════════════════════════════════════════════════════════════════════
  AEGIS SCM — SYSTEM CONFIGURATION & SECURITY POSTURE SNAPSHOT
══════════════════════════════════════════════════════════════════════════════
  TARGET HOST:      aegis-lab-linux
  ENDPOINT:         127.0.0.1:2222 (Zone: lab-docker-net)
  PLATFORM / OS:    LINUX (Kernel 5.15.0-101-generic)
  ENVIRONMENT:      LAB | Criticality: TIER_2
  CREDENTIAL REF:   vault://linux/lab/ssh-key [VAULT ENFORCED]
  FLEET TAGS:       lab, ubuntu-18.04, sshd-target
──────────────────────────────────────────────────────────────────────────────
  ASSIGNED SECURITY BASELINE:
  Policy:           CIS Ubuntu Linux Benchmark v2.0
  Compliance Score: 78.5% (21 Pass, 2 Fail, 1 Drift)
  Drift Velocity:   +1.5% / week (Last Scan: 2026-10-01 19:30 UTC)
──────────────────────────────────────────────────────────────────────────────
  ACTIVE CONFIGURATION DRIFT & FINDINGS:
    • CIS-LNX-SSH-01: 'PermitRootLogin' is currently 'yes' (Expected: 'no')
    • CIS-LNX-PW-01:  'PASS_MIN_LEN' is currently '8' (Expected: >= '14')
    • CIS-LNX-SYS-03: 'fs.protected_symlinks' is currently '0' (Expected: '1')
══════════════════════════════════════════════════════════════════════════════
```

#### Stage 3: Authorization Gate & Vault Handshake
- **Implementation File:** [`backend/apps/aegis-cli/src/transport/vaultResolver.js`](file:///d:/Aegis%20SCM/backend/apps/aegis-cli/src/transport/vaultResolver.js)
- **Technical Operation:**
  1. Prompts the operator with a streamlined confirmation:  
     `Connect to aegis-lab-linux (127.0.0.1:2222)? [Y/n]`
  2. Resolves the credential URI (`vault://...`) into ephemeral runtime authentication parameters.
  3. Rejects **direct/bootstrap root login** in the ordinary connection path (Rule 4, RFC 7807 403 Forbidden). Phase 1c does not remove this control; it introduces a separate managed JIT elevation path after the least-privilege session is already established.
  4. Wraps ordinary session credentials within `VaultResolver.withEphemeralCredentials()` to guarantee memory erasure upon disconnect.

#### Stage 4: Live Device Shell & SCM Workbench
- **Implementation File:** [`backend/apps/aegis-cli/src/workbench/scmWorkbench.js`](file:///d:/Aegis%20SCM/backend/apps/aegis-cli/src/workbench/scmWorkbench.js)
- **Technical Operation:**
  1. Emits session start event `SCM_OPERATOR_SESSION_STARTED` to the audit ledger.
  2. Displays the connection banner highlighting active zero-mutation security boundaries.
  3. Spawns an interactive shell prompt: `aegis@<hostname>:~$ `.
  4. Dispatches commands to the SCM inspection suite or passes through safe, read-only system inspection commands (`whoami`, `uname`, `ls`, `ps`, `cat`, `sysctl`, etc.).
  5. Exposes managed privilege-lifecycle commands: `elevate` enters the Phase 1c policy/Vault workflow; `drop` returns the active identity to `aegis-audit` and clears JIT root material.

---

### 3. Phase 1c: JIT Privilege Elevation Workflow

Phase 1c adds a **controlled exception path for deep read-only security inspection**. It does **not** permit direct root SSH login and does **not** relax the Zero-Mutation invariant. The operator first establishes the normal least-privilege `aegis-audit` session, then requests JIT elevation through the explicit `elevate` workflow.

#### 3.1 Mandatory Business Justification Gate

The operator invokes:

```text
aegis@aegis-lab-linux:~$ elevate
```

A business reason is mandatory. An empty response cancels the request:

```text
Enter mandatory business justification for root elevation:
Elevation cancelled: Business justification is mandatory for JIT root access.
```

A valid request carries the reason forward as elevation-session context, for example:

```text
Audit of /etc/shadow for CIS compliance
```

#### 3.2 Three-Stage JIT Authorization and Credential Flow

The demonstrated Phase 1c sequence is:

1. **Policy entitlement verification** - the CLI queries Policy Service through the Gateway and receives a JIT SCM decision for the target asset/tier. The successful terminal flow shows `APPROVED_JIT_SCM` and an elevation UUID.
2. **Ephemeral root secret checkout** - the CLI resolves the privileged Vault secret associated with the existing target session. In the supplied terminal capture, the resolved path is `linux/lab/ssh-key/root-elevation`. The secret is runtime-only and belongs to the elevation lifecycle rather than the base login lifecycle.
3. **Transport-session privilege upgrade** - the already-established target session is upgraded into a privileged inspection context. This is materially different from opening a new unmanaged `root@host` SSH connection.

#### 3.3 Elevated Session State

After successful approval, the workbench transitions from:

```text
aegis@<hostname>:~$
```

to the visually distinct privileged prompt:

```text
root@<hostname>:~#
```

The supplied terminal run reports:

- **Active identity:** `root (UID 0, GID 0)`
- **Policy gate:** approved by Policy Service for Tier 2 SCM JIT elevation
- **Audit event:** `SCM_ROOT_PRIVILEGE_ELEVATED`
- **Deep inspection:** restricted security telemetry such as `/etc/shadow`, `/etc/sudoers`, and restricted audit logs
- **Zero-Mutation:** still active; file writes, deletes, permission changes, and unmanaged escalation remain blocked

#### 3.4 Demotion and Credential Destruction

`drop` (or session termination) returns the operator to the unprivileged `aegis-audit` identity. The JIT root credential material is cleared from memory and the privilege lifecycle is closed with the corresponding audit event:

```text
SCM_ROOT_PRIVILEGE_DROPPED
```

The security invariant therefore becomes:

```text
Direct / unmanaged root access -> DENIED
Managed JIT elevation -> business justification -> Policy Service approval -> ephemeral Vault root secret -> deep read-only inspection -> drop -> memory zeroing
```

#### 3.5 Security Model Reconciliation

Phase 1c changes the interpretation of the fourth denied right. `ROOT_ESCALATION` now means **direct root login and unmanaged escalation are prohibited**. The explicit `elevate` command is a separate, audited control path that may temporarily activate UID 0 only after policy approval. Even in that state, `FILE_WRITE`, `PERMISSION_MODIFY`, and `FILE_DELETE` remain denied.

---

### 4. Terminal Stream & Transport Engineering (Phase 1b)

#### Resolving Windows Node.js Stream Buffering & Keystroke Leakage
In early iterations, mixing Node.js `readline.emitKeypressEvents(process.stdin)` in raw mode with standard line readers caused unbuffered keystrokes (such as pressing `Y` or arrow keys) to leak directly into standard input, corrupting subsequent prompts on Windows.

**Solution (`src/ui/terminal.js`):**
We engineered a single, centralized `TerminalSession` singleton that:
- Maintains a continuous, dedicated line buffer (`rl = readline.createInterface({ input: process.stdin, output: process.stdout })`).
- Disables raw mode manipulation to guarantee full compatibility with Windows PowerShell, CMD, Windows Terminal, and Linux/macOS PTYs.
- Implements an atomic, promise-based `term.ask(prompt)` function that prevents cross-prompt listener leaks.

#### Dual-Mode Transport Plane: Live SSH2 & Simulated Engine
To support both production SSH infrastructure and zero-dependency offline local developer testing, the transport layer (`src/transport/sshSession.js`) implements dual operating modes:

1. **Live SSH2 Channel:**
   - Instantiates an authenticated `ssh2.Client` using ephemeral ed25519 or RSA keys resolved from Vault.
   - Enforces a 3,000ms connection timeout and establishes full remote command streaming with multiplexed `stdout` and `stderr` channels.
2. **Deterministic SCM Simulation Engine:**
   - Seamlessly activates when the target daemon is offline or credentials lack private keys.
   - Accurately simulates Linux kernel state (`sysctl`), file inspection (`cat /etc/ssh/sshd_config`), processes (`ps aux`), and benchmark assertions without requiring Docker or network connectivity.

---

### 5. Strict SCM Security Perimeter: The 4 Denied Rights

In SCM inspection, operators must verify security configuration without modifying or contaminating production state. To protect target environments from accidental configuration drift, privilege abuse, malware execution, or file tampering, `@aegis/cli` implements the **Zero-Mutation Read-Only Invariant** via [`src/security/rightsPolicy.js`](file:///d:/Aegis%20SCM/backend/apps/aegis-cli/src/security/rightsPolicy.js).

```
╔════════════════════════════════════════════════════════════════════════════╗
║               ❌ [ACCESS DENIED: SCM POLICY VIOLATION]                     ║
╚════════════════════════════════════════════════════════════════════════════╝
  Denied Right:   Writing to files
  Category:       FILE_WRITE
  Reason:         SCM operates strictly in read-only audit mode. File creation,
                  modification, writing, appending, and in-place replacements
                  are strictly prohibited.
  Blocked Command: echo "test" > /etc/resolv.conf
  Incident UUID:  viol-4487d236
  Audit Ledger:   Recorded in tamper-evident hash-chained audit ledger
```

#### Rule 1: Denied File Mutations (Writing to Files)
- **Category:** `FILE_WRITE`
- **Technical Restrictions:**
  - Redirection operators: `>`, `>>`, `1>`, `2>`, `&>`, `>|` (e.g. `cat > file`, `echo foo >> /etc/hosts`).
  - Output piping into writing utilities: `\|\s*(?:tee|dd)\b`.
  - File creation and truncation commands: `\b(?:touch|truncate|dd)\b`.
  - Copy and Move operations: `\b(?:cp|mv)\b` (preventing destination overwrites).
  - Interactive or stream text editors: `\b(?:nano|vi|vim|emacs|ed|pico|joe)\b`.
  - In-place stream modification flags: `\bsed\s+.*-[a-zA-Z]*i\b`, `\bawk\s+.*-[a-zA-Z]*i\b`.
  - Script write invocations: Python/Perl/Ruby one-liners attempting `open(..., 'w')`.

#### Rule 2: Denied Permission & ACL Modifications
- **Category:** `PERMISSION_MODIFY`
- **Technical Restrictions:**
  - Linux permission, ownership, and extended attribute utilities: `\b(?:chmod|chown|chgrp|setfacl|chattr|fattr)\b`.
  - Flag-based permission alterations: `--chmod`, `--chown`.
  - Windows Access Control List and attribute utilities: `\b(?:icacls|cacls|attrib)\b`.

#### Rule 3: Denied Deletions & Unlinking
- **Category:** `FILE_DELETE`
- **Technical Restrictions:**
  - Linux file deletion, directory removal, and wiping tools: `\b(?:rm|rmdir|unlink|shred|wipe|srm)\b`.
  - Windows file removal utilities: `\b(?:del|erase)\b`.

#### Rule 4: Denied Direct Root SSH Login & Unmanaged Privilege Escalation
- **Category:** `ROOT_ESCALATION`
- **Technical Restrictions:**
  - **Base-session credential enforcement:** ordinary/direct authentication as username `root` is rejected. Operators establish the session as the least-privilege `aegis-audit` identity.
  - **Unmanaged shell-escalation enforcement:** direct shell attempts to bypass the JIT workflow are intercepted:
    - `\bsudo\s+(?:su\b|-i\b|-s\b|bash\b|sh\b|zsh\b|csh\b|tcsh\b|\/bin\/bash\b|\/bin\/sh\b)`
    - `\bsu\s+(?:-|root\b|--login\s+root\b)`
    - Bare `su` (`^\s*su\s*$`)
    - `\bsudo\s+-u\s*root\b`
    - `\bdoas\s+(?:su\b|-s\b|bash\b|sh\b)`
  - **Managed exception:** `elevate` is not treated as a raw escalation command. It enters the Phase 1c business-justification, Policy Service, Vault, audit, and demotion workflow described above.

#### Incident Interception, Audit Ledger Emission & Cryptographic Chaining
When a denied command is entered:
1. `validateCommand(command)` parses compound commands (`&&`, `||`, `;`, `|`) and regex patterns.
2. The command is intercepted **before transmission** to the target SSH channel.
3. An `ACCESS_DENIED` entry is appended to the local session history alongside a SHA-256 digest.
4. A high-priority `SCM_ACCESS_DENIED_VIOLATION` event is posted to the centralized `audit-service`:

```json
{
  "event_type": "SCM_ACCESS_DENIED_VIOLATION",
  "actor_id": "secops-operator",
  "actor_role": "SCM_AUDITOR",
  "payload": {
    "targetAssetId": "00000000-0000-0000-0000-000000000001",
    "details": {
      "sessionId": "sess-9e39c7aa",
      "incidentId": "viol-4487d236",
      "command": "chmod 777 /etc/passwd",
      "category": "PERMISSION_MODIFY",
      "reason": "SCM inspection cannot alter file system permissions, ownership, or access control lists (ACLs).",
      "action": "BLOCKED"
    },
    "timestamp": "2026-10-02T07:05:30.120Z"
  }
}
```

---

### 6. Microservices Inspection Pipeline Integration

The CLI connects directly to the Aegis SCM microservices cluster via the API Gateway reverse proxy (`http://localhost:8081`).

![Figure 6.1: Aegis SCM Distributed Microservices Cluster & Asynchronous Inspection Pipeline](diagrams/scm-microservices-topology.jpg)
*Figure 6.1: Aegis SCM Distributed Microservices Cluster & Asynchronous Inspection Pipeline.*

#### 5-Stage Assessment Execution Flow
When the operator executes `scan` (or runs `aegis --mode scan`), the tool executes a synchronized 5-stage inspection:

```
[1/5] Querying Policy Service via Gateway (http://localhost:8081)...
      ✔ Selected Policy: CIS Ubuntu Linux 18.04 LTS Benchmark (POL-CIS-UBUNTU-1804 v1.0.0)

[2/5] Triggering Assessment Job in Assessment Service...
      ✔ Assessment Job Queued: ID scan-muqme972 (Status: QUEUED)

[3/5] Executing Read-Only Inspection Controls on aegis-lab-linux...
      ✖ FAIL  CIS-LNX-SSH-01   Ensure SSH PermitRootLogin is disabled
               Expected: "PermitRootLogin no" | Observed: "PermitRootLogin yes"
      ✔ PASS  CIS-LNX-SSH-02   Ensure SSH Protocol 2 is enforced
      ✖ FAIL  CIS-LNX-PW-01    Ensure minimum password length is 14 or greater
               Expected: "PASS_MIN_LEN 14" | Observed: "PASS_MIN_LEN 8"
      ✖ FAIL  CIS-LNX-SYS-03   Ensure fs.protected_symlinks is enabled
               Expected: "fs.protected_symlinks = 1" | Observed: "fs.protected_symlinks = 0"

[4/5] Querying Finding Service for Configuration Drift & Findings...
      ✔ Drift Analysis: 1 unmanaged drifts detected
      ✔ Security Findings: 2 open finding(s)

[5/5] Committing Assessment Attestation into Audit Ledger...
      ✔ Cryptographic attestation committed (SHA-256 Chained)
```

#### Interactive SCM Commands Reference

| Command | Action | Microservice Invoked |
| :--- | :--- | :--- |
| `scan` / `inspect` | Triggers the complete 5-stage automated SCM assessment | `assessment-service`, `policy-service`, `finding-service`, `audit-service` |
| `drift` | Fetches active baseline deviations and unreconciled drift | `finding-service` (`GET /api/v1/drift/:id`) |
| `findings` | Lists open security vulnerabilities mapped to compliance frameworks | `finding-service` (`GET /api/v1/findings`) |
| `policies` | Displays registered CIS and regulatory compliance benchmark policies | `policy-service` (`GET /api/v1/policies`) |
| `rights` | Displays the active Rights Denied security policy banner | Local Policy Engine (`rightsPolicy.js`) |
| `check <ctrl>` | Runs an isolated single CIS control check with expected vs live diff | Target SSH Transport (`sshSession.js`) |
| `diff <file>` | Compares live target configuration file against golden baseline | Target SSH Transport (`cat`) |
| `cat <file>` | Safely displays configuration file contents in read-only mode | Target SSH Transport (`cat`) |
| `sysctl <param>` | Inspects kernel configuration parameter | Target SSH Transport (`sysctl`) |
| `remediate <ctrl>` | Previews dry-run Ansible remediation playbook without modifying state | Local Template Engine |
| `history` | Displays session command history and SHA-256 integrity digests | Local Session Log |
| `elevate` | Requests policy-governed JIT root inspection; requires business justification, policy entitlement, ephemeral Vault root secret, and audit event | `policy-service`, Vault resolver, `audit-service`, target session transport |
| `drop` | Ends JIT root inspection, restores `aegis-audit`, zeros privileged material, and records demotion | Vault resolver, `audit-service`, target session transport |
| `exit` / `quit` | Closes channel, zeros memory credentials, and commits session log | `audit-service` (`POST /api/v1/audit/events`) |

---

### 7. Memory Zeroing & Cryptographic Hygiene Protocols

To comply with **Golden Rule 5 (Ephemeral Secrets & Immediate Memory Zeroing)**, runtime credentials resolved from Vault are strictly guarded:
- Credentials exist only within the ephemeral closure of `VaultResolver.withEphemeralCredentials(vaultUri, async (creds) => { ... })`.
- In the `finally` block of the resolver:
  ```javascript
  finally {
    if (creds) {
      creds.username = null;
      creds.privateKey = null;
      creds.passphrase = null;
      creds.vaultPath = null;
    }
    logger.debug('CLI ephemeral credentials safely zeroed from memory buffer.');
  }
  ```
- No plaintext passwords, SSH keys, or access tokens are ever written to disk, cached in dotfiles, or persisted in process state.
- Phase 1c applies the same lifecycle discipline to the JIT root secret: it exists only for the elevation window and is cleared on `drop` or disconnect.

---

### 8. Verification, Test Suites & Qualification Matrix

The implementation was qualified across unit, integration, and end-to-end regression suites in the monorepo:

| Component / Test Suite | Scope & Invariants Verified | Result |
| :--- | :--- | :---: |
| **`cli.test.js` (UI Colors & Table)** | Unicode width calculation, ANSI escaping, and responsive padding. | **PASS** |
| **`cli.test.js` (VaultResolver)** | Vault URI validation (`vault://`), ephemeral lifecycle, and Rule 5 memory zeroing. | **PASS** |
| **`cli.test.js` (Root Login Rejection)** | Rejection of `username: 'root'` at resolver with RFC 7807 403 Forbidden. | **PASS** |
| **`cli.test.js` (SSH Session & Root Block)** | Live and simulation transport switching; immediate error if root user attempts connection. | **PASS** |
| **`cli.test.js` (Denied Right 1: File Write)** | Verification that `echo >`, `cat >>`, `touch`, `cp`, `mv`, `nano`, `vi`, `sed -i` are blocked. | **PASS** |
| **`cli.test.js` (Denied Right 2: Permissions)** | Verification that `chmod`, `chown`, `chgrp`, `setfacl`, `chattr`, `icacls`, `attrib` are blocked. | **PASS** |
| **`cli.test.js` (Denied Right 3: Deletions)** | Verification that `rm`, `rmdir`, `unlink`, `shred`, `wipe`, `del` are blocked. | **PASS** |
| **`cli.test.js` (Denied Right 4: Root Escalation)** | Verification that `sudo su`, `su -`, `su root`, `sudo -i`, `sudo bash/sh` are blocked. | **PASS** |
| **`cli.test.js` (Read-Only Inspection Allowed)** | Validation that `whoami`, `cat`, `grep`, `ps`, `ls`, `sysctl`, `df -h` are permitted. | **PASS** |
| **`cli.test.js` (Workbench Access Denied)** | Verification of `ACCESS_DENIED` status tagging, command history hashing, and audit logging. | **PASS** |
| **`cli.test.js` (Microservices Assessment)** | Full execution of `triggerAssessmentScan`, `getPolicies`, `getDrift`, and `emitAuditEvent`. | **PASS** |
| **Monorepo Microservices Test Suites (18 suites)** | `asset-service`, `policy-service`, `assessment-service`, `job-orchestrator`, `collector`, `finding-service`, `audit-service`, `api-gateway`, `@aegis/contracts`, `@aegis/logger`, `@aegis/messaging`. | **PASS** |

#### Test Execution Summary
```bash
npm test
```
```text
ℹ tests 128
ℹ suites 21
ℹ pass 128
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

> **Verification note:** the 128/128 tests and 21-suite totals are taken from the supplied Phase 1a/1b/1c PR summary. The exact new Phase 1c test names/output were not included in the source materials provided for this documentation update.

---

### 9. Consistency Review & Documentation Corrections

This update reconciles the original Phase 1a/1b report with the supplied Phase 1c terminal evidence and PR summary:

1. **Root-control semantics:** the previous phrase “root escalation is denied” is narrowed to **direct/unmanaged root escalation is denied**. `elevate` is a distinct managed JIT workflow.
2. **Zero-Mutation under root:** Phase 1c unlocks additional read visibility, not mutation authority. File writes, permission changes, and deletions remain prohibited in the elevated shell.
3. **Credential lifecycle:** the base audit credential and JIT root credential are separate ephemeral lifecycles. The JIT secret is destroyed on `drop` or disconnect.
4. **Audit terminology:** the supported material demonstrates a tamper-evident **SHA-256 chained audit ledger**. This report deliberately does not claim a Merkle-tree or blockchain implementation because no implementation evidence for those specific structures was supplied.
5. **Verification totals:** the earlier report contained 123 tests across 20 suites; the supplied PR summary updates the project total to 128 tests across 21 suites.


---

### Conclusion & Phase 1 Deliverables Sign-off

Phase 1 establishes a secure foundation for the Aegis SCM Fleet CLI across three coordinated capabilities:
- **Phase 1a:** fleet discovery, posture-first authorization, and least-privilege interactive inspection.
- **Phase 1b:** protocol-separated connectivity across the control plane, message broker, Vault abstraction, and target transport plane.
- **Phase 1c:** policy-approved JIT root inspection with mandatory business justification, ephemeral privileged credentials, explicit audit events, and deterministic demotion.

Across all three phases, the Zero-Mutation invariant remains active: root visibility may expand for authorized deep inspection, but write, permission-modification, deletion, and unmanaged escalation operations remain blocked. Audit records remain SHA-256 chained and credentials are memory-scoped rather than persistently stored.
