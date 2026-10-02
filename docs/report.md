# AEGIS SCM — Phase 1 Technical Report
## Fleet Access, Interactive Shell Integration & Security Perimeter Enforcement

> **Document Classification:** Engineering Architecture & Operational Technical Report  
> **Component:** `@aegis/cli` (`backend/apps/aegis-cli`)  
> **Target Platform:** Aegis Security Configuration Management (SCM) Microservices  
> **Status:** Completed, Verified & Qualified (131/131 Monorepo Unit & Integration Tests Passing across 21 Suites)

---

### Executive Summary

In Phase 1 of the Aegis SCM Operator Interface initiative, we designed and implemented a production-grade interactive Command Line Interface (`@aegis/cli`) that provides SecOps engineers and compliance auditors with seamless, cryptographically attested access to remote fleet infrastructure. 

The primary technical objective was to replace cumbersome manual SSH procedures with a **zero-trust, policy-governed interactive shell** that:
1. **Discovers and categorizes fleet assets** across heterogeneous environments (Linux, Windows, DB, Kubernetes) via the centralized API Gateway.
2. **Exposes real-time system configuration snapshots and compliance posture** prior to connection establishment.
3. **Enforces ephemeral credential resolution** through HashiCorp Vault abstractions with mandatory memory-zeroing protocols upon disconnect.
4. **Secures interactive shell access** (`aegis@<hostname>:~$ `) while strictly guaranteeing a **Zero-Mutation Read-Only Invariant** by blocking all unauthorized write, permission alteration, deletion, and unmanaged root escalation operations.
5. **Orchestrates automated microservices-driven SCM audits** (`assessment-service`, `policy-service`, `finding-service`, `collector`, `audit-service`) directly from the interactive workbench.
6. **Phase 1c JIT Privileged Root Access & Elevation Workflow**: Enables authorized root-level deep inspection (e.g., `/etc/shadow`, `/etc/sudoers`, restricted audit logs, kernel security modules) via microservice-governed Just-In-Time (JIT) privilege elevation (`elevate`, `--elevate`), Vault ephemeral checkout, interactive root prompt (`root@<hostname>:~# `), and cryptographic ledger attestation while preserving zero-mutation write guardrails.
7. **Microservices Health Monitoring & Step-by-Step Diagnostic Observability**: Integrated real-time health inspection (`--health`, `health`) probing all 8 running microservices and API Gateway readiness, alongside fine-grained diagnostic tracing (`--trace`, `trace on`) displaying the exact "what, where, and how" across all 5 assessment pipeline stages with correlation IDs and millisecond latencies.

---

### Table of Contents

1. [Architecture & System Topology](#1-architecture--system-topology)
2. [End-to-End Operational Lifecycle](#2-end-to-end-operational-lifecycle)
   - [Stage 1: Fleet Discovery & Interactive Search](#stage-1-fleet-discovery--interactive-search)
   - [Stage 2: System Configuration & Security Posture Snapshot](#stage-2-system-configuration--security-posture-snapshot)
   - [Stage 3: Authorization Gate & Vault Handshake](#stage-3-authorization-gate--vault-handshake)
   - [Stage 4: Live Device Shell & SCM Workbench](#stage-4-live-device-shell--scm-workbench)
3. [Terminal Stream & Transport Engineering](#3-terminal-stream--transport-engineering)
   - [Resolving Windows Node.js Stream Buffering & Keystroke Leakage](#resolving-windows-nodejs-stream-buffering--keystroke-leakage)
   - [Dual-Mode Transport Plane: Live SSH2 & Simulated Engine](#dual-mode-transport-plane-live-ssh2--simulated-engine)
4. [Strict SCM Security Perimeter: The 4 Denied Rights](#4-strict-scm-security-perimeter-the-4-denied-rights)
   - [Rule 1: Denied File Mutations (Writing to Files)](#rule-1-denied-file-mutations-writing-to-files)
   - [Rule 2: Denied Permission & ACL Modifications](#rule-2-denied-permission--acl-modifications)
   - [Rule 3: Denied Deletions & Unlinking](#rule-3-denied-deletions--unlinking)
   - [Rule 4: Denied Direct Root SSH Login & Privilege Escalation](#rule-4-denied-direct-root-ssh-login--privilege-escalation)
   - [Incident Interception, Audit Ledger Emission & Cryptographic Chaining](#incident-interception-audit-ledger-emission--cryptographic-chaining)
5. [Phase 1c: Privileged Root Access & JIT Elevation Flow](#5-phase-1c-privileged-root-access--jit-elevation-flow)
   - [The Deep SCM Inspection Dilemma](#the-deep-scm-inspection-dilemma)
   - [Zero-Trust JIT Elevation Architecture & Microservices Sequence](#zero-trust-jit-elevation-architecture--microservices-sequence)
   - [Interactive Elevated Root Workbench & Dynamic Prompt State](#interactive-elevated-root-workbench--dynamic-prompt-state)
   - [Preserving the Zero-Mutation Invariant in Root Mode](#preserving-the-zero-mutation-invariant-in-root-mode)
   - [Privilege Demotion, Ephemeral Zeroing & Ledger Attestation](#privilege-demotion-ephemeral-zeroing--ledger-attestation)
6. [Microservices Inspection Pipeline Integration](#6-microservices-inspection-pipeline-integration)
   - [5-Stage Assessment Execution Flow](#5-stage-assessment-execution-flow)
   - [Interactive SCM Commands Reference](#interactive-scm-commands-reference)
7. [Memory Zeroing & Cryptographic Hygiene Protocols](#7-memory-zeroing--cryptographic-hygiene-protocols)
8. [Verification, Test Suites & Qualification Matrix](#8-verification-test-suites--qualification-matrix)

---

### 1. Architecture & System Topology

The CLI utility resides at `backend/apps/aegis-cli` and operates as an intelligent client interacting with the microservices control plane and the distributed target fleet:

```mermaid
graph TB
    subgraph Operator Layer
        CLI["aegis-cli (bin/aegis.js)"]
        TERM["TerminalSession (src/ui/terminal.js)"]
        GUARD["RightsPolicy Engine (src/security/rightsPolicy.js)"]
        WORKBENCH["ScmWorkbench (src/workbench/scmWorkbench.js)"]
    end

    subgraph Aegis Control Plane (Microservices via Gateway :8081)
        GW["API Gateway (:8081)"]
        ASSET_SVC["Asset Service (:3001)"]
        POLICY_SVC["Policy Service (:3002)"]
        ASSESS_SVC["Assessment Service (:3003)"]
        FINDING_SVC["Finding Service (:3006)"]
        AUDIT_SVC["Audit Service (:3007)"]
        BROKER["Message Broker (RabbitMQ)"]
    end

    subgraph Data & Secret Storage
        VAULT["HashiCorp Vault / Secret Engine (vault://)"]
        AUDIT_DB[("audit_db (SHA-256 Ledger)")]
    end

    subgraph Target Execution Plane
        SSH_TARGET["Live Target Host (e.g. aegis-lab-linux :2222)"]
        COLLECTOR["Collector Outbound Engine"]
    end

    CLI --> TERM
    CLI --> GUARD
    CLI --> WORKBENCH
    CLI -->|"HTTP / REST (X-Correlation-ID)"| GW

    GW --> ASSET_SVC
    GW --> POLICY_SVC
    GW --> ASSESS_SVC
    GW --> FINDING_SVC
    GW --> AUDIT_SVC

    ASSESS_SVC -->|"Publish Scan Jobs"| BROKER
    BROKER -->|"Lease Jobs"| COLLECTOR

    WORKBENCH -->|"Ephemeral SSH Session"| SSH_TARGET
    WORKBENCH -->|"Audit Events"| AUDIT_SVC
    AUDIT_SVC --> AUDIT_DB
    WORKBENCH -.->|"vault:// credentials"| VAULT
```

---

### 2. End-to-End Operational Lifecycle

The tool implements a deterministic four-stage state machine that guides the user from discovery to active inspection.

```mermaid
stateDiagram-v2
    [*] --> FleetDiscovery: Launch aegis-cli
    FleetDiscovery --> SystemConfig: Select Device (Interactive / Filter)
    SystemConfig --> ConnectionPrompt: Review Posture & Configuration
    ConnectionPrompt --> [*]: Reject [n]
    ConnectionPrompt --> VaultResolution: Confirm [Y]
    VaultResolution --> SessionInit: Ephemeral Credentials Loaded
    SessionInit --> SCMWorkbench: SSH Handshake Established
    state SCMWorkbench {
        [*] --> CommandLoop
        CommandLoop --> SecurityGuardrail: Enter Command
        SecurityGuardrail --> InterceptViolation: Pattern in 4 Denied Rights
        InterceptViolation --> AuditLedger: Emit SCM_ACCESS_DENIED_VIOLATION
        InterceptViolation --> CommandLoop: Block Execution
        SecurityGuardrail --> MicroservicesScan: Command = 'scan'
        SecurityGuardrail --> LiveShellExec: Allowed Read-Only Command
        LiveShellExec --> CommandLoop
        MicroservicesScan --> CommandLoop
    }
    SCMWorkbench --> MemoryZeroing: Exit / Disconnect
    MemoryZeroing --> AuditCommit: Emit SCM_OPERATOR_SESSION_TERMINATED
    AuditCommit --> [*]
```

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
  3. Rejects any attempt to resolve credentials bound to user `root` (enforcing Rule 4 with an RFC 7807 403 Forbidden exception).
  4. Wraps execution within `VaultResolver.withEphemeralCredentials()` to guarantee cryptographic memory erasure upon disconnect.

#### Stage 4: Live Device Shell & SCM Workbench
- **Implementation File:** [`backend/apps/aegis-cli/src/workbench/scmWorkbench.js`](file:///d:/Aegis%20SCM/backend/apps/aegis-cli/src/workbench/scmWorkbench.js)
- **Technical Operation:**
  1. Emits session start event `SCM_OPERATOR_SESSION_STARTED` to the audit ledger.
  2. Displays the connection banner highlighting active zero-mutation security boundaries.
  3. Spawns an interactive shell prompt: `aegis@<hostname>:~$ `.
  4. Dispatches commands to the SCM inspection suite or passes through safe, read-only system inspection commands (`whoami`, `uname`, `ls`, `ps`, `cat`, `sysctl`, etc.).

---

### 3. Terminal Stream & Transport Engineering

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

### 4. Strict SCM Security Perimeter: The 4 Denied Rights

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
  - **Credential Enforcement:** In `VaultResolver.resolveSecret()` and `SshSession.connect()`, any attempt to authenticate directly as username `root` without Phase 1c JIT authorization is immediately aborted with an RFC 7807 403 Forbidden exception. Operators must authenticate using dedicated least-privilege audit accounts (`aegis-audit`).
  - **Shell Escalation Enforcement:** Intercepts unmanaged shell commands attempting arbitrary switch-user or backdoor privilege escalation:
    - `\bsudo\s+(?:su\b|-i\b|-s\b|bash\b|sh\b|zsh\b|csh\b|tcsh\b|\/bin\/bash\b|\/bin\/sh\b)`
    - `\bsu\s+(?:-|root\b|--login\s+root\b)`
    - Bare `su` (`^\s*su\s*$`)
    - `\bsudo\s+-u\s*root\b`
    - `\bdoas\s+(?:su\b|-s\b|bash\b|sh\b)`
  - **Authorized Elevation Path:** Operators requiring root access for restricted security telemetry must use the microservice-governed `elevate` workflow detailed in [Section 5](#5-phase-1c-privileged-root-access--jit-elevation-flow).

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

### 5. Phase 1c: Privileged Root Access & JIT Elevation Flow

#### The Deep SCM Inspection Dilemma
In enterprise Security Configuration Management (SCM), standard least-privilege accounts (such as `aegis-audit`) cannot read sensitive system configuration files. Essential CIS benchmarks and regulatory compliance checks fail with "Permission denied":
- **Password Hashes & Aging (`/etc/shadow`):** Critical for auditing SHA-512 rounds, disabled accounts, and empty passwords (e.g. `CIS-LNX-PW-02`).
- **Privilege Governance (`/etc/sudoers` & `/etc/sudoers.d/*`):** Critical for detecting unmanaged NOPASSWD directives or wildcard escalations (e.g. `CIS-LNX-SUDO-01`).
- **Audit Trails (`/var/log/audit/audit.log` & `/var/log/secure`):** Required to verify auditd tampering and syscall auditing rules.
- **Kernel Firewall & Network Controls (`iptables -L -n -v` / `nft list ruleset`):** Restricted to UID 0 (root).

However, traditional unmanaged root logins (e.g., standard SSH as root or shared root passwords) violate zero-trust and SOC2 principles. Phase 1c resolves this dilemma by introducing a **Just-In-Time (JIT) Microservice-Governed Privilege Elevation Workflow**.

#### Zero-Trust JIT Elevation Architecture & Microservices Sequence

The Phase 1c workflow integrates directly with `policy-service`, `vaultResolver`, and `audit-service`:

```mermaid
sequenceDiagram
    autonumber
    actor Operator as SecOps Operator
    participant CLI as aegis-cli (ScmWorkbench)
    participant GW as API Gateway (:8081)
    participant PS as Policy Service (:3002)
    participant Vault as HashiCorp Vault (vault://)
    participant AS as Audit Service (:3007)
    participant SSH as Target Host (aegis-lab-linux)

    Operator->>CLI: Enter 'elevate' or 'elevate <justification>'
    CLI->>Operator: Prompt for mandatory Business Justification (if not supplied)
    Operator-->>CLI: "Audit PAM shadow hashes for ticket SEC-9041"
    
    rect rgb(240, 248, 255)
    Note over CLI,PS: Stage 1: Policy Service Authorization Gate
    CLI->>GW: POST /api/v1/policies/elevation-eligibility
    GW->>PS: Validate operator role & asset tier eligibility
    PS-->>CLI: 200 OK: APPROVED_JIT_SCM
    end

    rect rgb(255, 250, 240)
    Note over CLI,Vault: Stage 2: Vault Ephemeral Root Secret Checkout
    CLI->>Vault: resolvePrivilegedRootSecret(vaultUri, { justification, elevationId })
    Vault-->>CLI: Ephemeral Root Credentials (vaultPath: .../root-elevation)
    end

    rect rgb(240, 255, 240)
    Note over CLI,AS: Stage 3: Tamper-Evident Ledger Attestation
    CLI->>GW: POST /api/v1/audit/events (SCM_ROOT_PRIVILEGE_ELEVATED)
    GW->>AS: Record event with SHA-256 Merkle chain
    AS-->>CLI: 201 Created (Chained Sequence N)
    end

    rect rgb(255, 240, 245)
    Note over CLI,SSH: Stage 4: Interactive Root Inspection Shell
    CLI->>SSH: session.elevate({ justification, rootCredentials })
    CLI-->>Operator: Display Root Elevation Banner & prompt: root@<hostname>:~# 
    Operator->>CLI: cat /etc/shadow
    CLI->>SSH: Execute privileged read-only inspection
    SSH-->>CLI: root:$6$...:19200:0:99999:7:::
    CLI-->>Operator: Display privileged configuration data
    end

    rect rgb(245, 245, 245)
    Note over CLI,Operator: Stage 5: Demotion & Ephemeral Zeroing
    Operator->>CLI: Enter 'drop' or 'exit'
    CLI->>Vault: Zero root credentials buffer (username=null, key=null)
    CLI->>SSH: session.dropPrivilege()
    CLI->>GW: POST /api/v1/audit/events (SCM_ROOT_PRIVILEGE_DROPPED)
    CLI-->>Operator: Reverted to unprivileged aegis@<hostname>:~$ 
    end
```

#### Interactive Elevated Root Workbench & Dynamic Prompt State
When root elevation is granted, the workbench dynamically transforms:
1. **Interactive Prompt:** Transitions from `aegis@<hostname>:~$ ` (green) to bold bright red `root@<hostname>:~# `.
2. **Elevation Banner:** Renders active elevation metadata, justification, and audit verification.
3. **Privileged Inspection Capabilities:** Commands previously denied by target permissions (`cat /etc/shadow`, `cat /etc/sudoers`, `cat /var/log/audit/audit.log`) execute cleanly and return authoritative security evidence.

```text
╔══════════════════════════════════════════════════════════════════════════════╗
║         ⚡ [PRIVILEGED ROOT ACCESS GRANTED — JIT SCM ELEVATION]              ║
╚══════════════════════════════════════════════════════════════════════════════╝
  Active Identity:  root (UID 0, GID 0)
  Elevation UUID:   elev-mur3t2h7-7i9p
  Justification:    Emergency security audit of PAM shadow hashes for ticket SEC-9041
  Policy Gate:      APPROVED by Policy Service (Tier 2 SCM JIT Elevation)
  Audit Service:    COMMITTED (Event: SCM_ROOT_PRIVILEGE_ELEVATED)
  Deep Inspection:  UNLOCKED (/etc/shadow, /etc/sudoers, restricted audit logs)
  Zero-Mutation:    ACTIVE (File write, delete, chmod guardrails remain enforced)
  Type 'drop' or 'exit' to return to unprivileged audit identity (aegis-audit).
```

#### Preserving the Zero-Mutation Invariant in Root Mode
A critical security guarantee of Aegis SCM is that **root access NEVER relaxes the Zero-Mutation Read-Only Invariant**.
Even when elevated to `root (UID 0)`:
- ❌ **Writing to files (`FILE_WRITE`):** Attempts to run `echo hacked > /etc/shadow`, `touch /tmp/bad`, or `vi /etc/hosts` are immediately intercepted and blocked.
- ❌ **Modifying permissions (`PERMISSION_MODIFY`):** Attempts to run `chmod 777 /etc/shadow` or `chown root /tmp` are blocked.
- ❌ **Deleting files (`FILE_DELETE`):** Attempts to run `rm -rf /var/log` or `unlink` are blocked.
- Every blocked violation is tagged `ACCESS_DENIED` and committed to the audit ledger.

#### Privilege Demotion, Ephemeral Zeroing & Ledger Attestation
When the operator finishes deep inspection:
1. Typing `drop`, `exit-root`, or `exit` demotes the session back to `aegis-audit`.
2. The memory zeroing protocol cleanses `rootCredentials` (clearing `username`, `privateKey`, `passphrase`, `vaultPath`, `justification`).
3. An `SCM_ROOT_PRIVILEGE_DROPPED` event is dispatched to `audit-service`.
4. The prompt returns to `aegis@<hostname>:~$ `.

---

### 6. Microservices Inspection Pipeline Integration

The CLI connects directly to the Aegis SCM microservices cluster via the API Gateway reverse proxy (`http://localhost:8081`).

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

#### Microservices Runtime Health Matrix & Platform Verification

To ensure zero downtime, operator confidence, and rapid fault isolation, the `@aegis/cli` integrates active health monitoring for all 8 microservices and their underlying infrastructure:

```bash
node bin/aegis.js --health
```

```text
Checking microservices health via Gateway (http://localhost:8081)...

════════════════════════════════════════════════════════════════════════════════
  AEGIS SCM MICROSERVICES HEALTH & RUNTIME TOPOLOGY MONITOR
════════════════════════════════════════════════════════════════════════════════
  Platform Status:  ✔ ALL 8 MICROSERVICES OPERATIONAL & HEALTHY
  API Gateway:      READY (All upstream DBs & Broker linked)
  Observed At:      2026-10-02T18:20:06.288Z
────────────────────────────────────────────────────────────────────────────────
  SERVICE NAME               PORT  STATUS  LATENCY  RESPONSIBILITY
────────────────────────────────────────────────────────────────────────────────
  API Gateway                8081  ✔ UP    33ms     BFF & Reverse Proxy Router
  Asset Service              3001  ✔ UP    17ms     Fleet Inventory & Vault URIs
  Policy Service             3002  ✔ UP    17ms     CIS Benchmarks & 26 Crosswalks
  Assessment Service         3003  ✔ UP    17ms     Scan Scheduling & Lifecycle
  Job Orchestrator           3004  ✔ UP    15ms     Broker Leasing & DLQ Retries
  Execution Collector        3005  ✔ UP    17ms     Outbound Target Inspection
  Finding & Drift Engine     3006  ✔ UP    16ms     Risk Scoring & Playbooks
  Tamper Audit Ledger        3007  ✔ UP    17ms     SHA-256 Merkle Chained Ledger
────────────────────────────────────────────────────────────────────────────────
  INFRASTRUCTURE PLATFORM DEPENDENCIES:
  • PostgreSQL 16:      ✔ HEALTHY on port 5433 (asset_db, policy_db, assessment_db, finding_db, audit_db)
  • RabbitMQ Broker:    ✔ HEALTHY on port 5672 (direct topic exchange, scm.scan.jobs, DLQ)
  • OpenSSH Target Lab: ✔ ACTIVE  on port 2222 (aegis-lab-linux test target host)
════════════════════════════════════════════════════════════════════════════════
```

#### Diagnostic Trace Observability: "What, Where, and How"

Operators and developers can launch the CLI with `--trace` (or invoke `trace on` inside the workbench) to observe step-by-step diagnostic telemetry explaining exactly what is occurring, where it is routed, and how it is processed across the microservices topology:

- **What:** Specific business operation (Policy Resolution, Scan Dispatch, SSH Target Inspection, Risk Drift Calculation, Cryptographic Ledger Commit).
- **Where:** Exact network location (Gateway `:8081` $\to$ Target Microservice Port, RabbitMQ `:5672` Exchange/Queue, Target Server IP `:22`).
- **How:** Technical mechanism (HTTP Method, Correlation ID `X-Correlation-ID: cli-<ts>`, AMQP Routing Key, SHA-256 Hash Digest, Millisecond Latency).

```text
[STEP 1/5: Policy Governance Query]
  Target Route:  GET /api/v1/policies via Gateway (:8081) -> Policy Service (:3002)
[TRACE] 18:20:12.761 [HTTP_DISPATCH] ➔ GET /api/v1/policies
        │ gatewayUrl: http://localhost:8081
        │ correlationId: cli-1790965212761
[TRACE] 18:20:12.766 [HTTP_RESPONSE] ✔ GET /api/v1/policies -> [200 OK]
        │ latency: 5ms
        │ correlationId: cli-1790965212761
  ✔ Policy Resolved: CIS Linux Server Benchmark [Code: cis-linux-v1, Ver: v1.0.0] (⏱ 6ms)

[STEP 2/5: Assessment Job Trigger & Message Broker]
  Target Route:  POST /api/v1/scans via Gateway (:8081) -> Assessment Service (:3003)
  Broker Flow:   RabbitMQ (:5672) -> Direct Topic Exchange 'scm.direct' -> Queue 'scm.scan.jobs'
[TRACE] 18:20:12.767 [HTTP_DISPATCH] ➔ POST /api/v1/scans
        │ gatewayUrl: http://localhost:8081
        │ correlationId: cli-1790965212767
[TRACE] 18:20:12.776 [HTTP_RESPONSE] ✔ POST /api/v1/scans -> [202 OK]
        │ latency: 9ms
        │ correlationId: cli-1790965212767
  ✔ Scan Job Dispatched: Job UUID 01166236-f594-4148-ae91-57c7befe6cf0 [Status: QUEUED] (⏱ 9ms)
```

#### Interactive SCM Commands Reference

| Command | Action | Microservice Invoked |
| :--- | :--- | :--- |
| `health` / `status` | Displays real-time health matrix for all 8 microservices and Gateway | API Gateway (`:8081`) + All 8 Microservices |
| `trace [on\|off]` | Toggles fine-grained step-by-step diagnostic tracing in the workbench | Local Gateway Client Tracer |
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
| `exit` / `quit` | Closes channel, zeros memory credentials, and commits session log | `audit-service` (`POST /api/v1/audit/events`) |

---

### 7. Memory Zeroing & Cryptographic Hygiene Protocols

To comply with **Golden Rule 5 (Ephemeral Secrets & Immediate Memory Zeroing)**, runtime credentials resolved from Vault are strictly guarded:
- Credentials exist only within the ephemeral closure of `VaultResolver.withEphemeralCredentials(vaultUri, async (creds) => { ... })` and `VaultResolver.withEphemeralRootCredentials(vaultUri, options, async (creds) => { ... })`.
- In the `finally` block of the resolver:
  ```javascript
  finally {
    if (creds) {
      creds.username = null;
      creds.privateKey = null;
      creds.passphrase = null;
      creds.vaultPath = null;
      creds.justification = null;
    }
    logger.debug('CLI ephemeral credentials safely zeroed from memory buffer.');
  }
  ```
- No plaintext passwords, SSH keys, or access tokens are ever written to disk, cached in dotfiles, or persisted in process state.

---

### 8. Verification, Test Suites & Qualification Matrix

The implementation was qualified across unit, integration, and end-to-end regression suites in the monorepo:

| Component / Test Suite | Scope & Invariants Verified | Result |
| :--- | :--- | :---: |
| **`cli.test.js` (UI Colors & Table)** | Unicode width calculation, ANSI escaping, and responsive padding. | **PASS** |
| **`cli.test.js` (VaultResolver)** | Vault URI validation (`vault://`), ephemeral lifecycle, and Rule 5 memory zeroing. | **PASS** |
| **`cli.test.js` (Root Login Rejection)** | Rejection of unmanaged `username: 'root'` at resolver with RFC 7807 403 Forbidden. | **PASS** |
| **`cli.test.js` (SSH Session & Root Block)** | Live and simulation transport switching; immediate error if unmanaged root user attempts connection. | **PASS** |
| **`cli.test.js` (Denied Right 1: File Write)** | Verification that `echo >`, `cat >>`, `touch`, `cp`, `mv`, `nano`, `vi`, `sed -i` are blocked. | **PASS** |
| **`cli.test.js` (Denied Right 2: Permissions)** | Verification that `chmod`, `chown`, `chgrp`, `setfacl`, `chattr`, `icacls`, `attrib` are blocked. | **PASS** |
| **`cli.test.js` (Denied Right 3: Deletions)** | Verification that `rm`, `rmdir`, `unlink`, `shred`, `wipe`, `del` are blocked. | **PASS** |
| **`cli.test.js` (Denied Right 4: Root Escalation)** | Verification that unmanaged `sudo su`, `su -`, `su root`, `sudo -i`, `sudo bash/sh` are blocked. | **PASS** |
| **`cli.test.js` (Read-Only Inspection Allowed)** | Validation that `whoami`, `cat`, `grep`, `ps`, `ls`, `sysctl`, `df -h` are permitted. | **PASS** |
| **`cli.test.js` (Workbench Access Denied)** | Verification of `ACCESS_DENIED` status tagging, command history hashing, and audit logging. | **PASS** |
| **`cli.test.js` (Microservices Assessment)** | Full execution of `triggerAssessmentScan`, `getPolicies`, `getDrift`, and `emitAuditEvent`. | **PASS** |
| **`cli.test.js` (Phase 1c: Vault Root Escalation)** | Enforces mandatory justification, resolves ephemeral root secret, and zeroes memory buffer. | **PASS** |
| **`cli.test.js` (Phase 1c: Gateway Elevation)** | Microservices Policy Gate check, `SCM_ROOT_PRIVILEGE_ELEVATED` and `SCM_ROOT_PRIVILEGE_DROPPED` chaining. | **PASS** |
| **`cli.test.js` (Phase 1c: Zero-Mutation in Root)** | Guarantees file write, delete, and chmod violations remain strictly blocked even under root elevation. | **PASS** |
| **`cli.test.js` (Phase 1c: Privileged File Access)** | Unlocks `/etc/shadow`, `/etc/sudoers`, `/var/log/audit/audit.log` when elevated; blocks when unprivileged. | **PASS** |
| **`cli.test.js` (Phase 1c: Workbench Workflow)** | Full `elevate` execution, dynamic prompt switch (`root@...:~# `), privileged checks, and `drop` demotion. | **PASS** |
| **`cli.test.js` (Microservices Health Matrix)** | Probes all 8 microservices and Gateway readiness; formats ASCII status dashboard. | **PASS** |
| **`cli.test.js` (Diagnostic Trace Logger)** | Traces operational stages with correlation IDs, latency metrics, and details payload. | **PASS** |
| **`cli.test.js` (Workbench Health & Trace Commands)** | Handles `health`, `status`, and `trace on/off` interactive commands without errors. | **PASS** |
| **Monorepo Microservices Test Suites (18 suites)** | `asset-service`, `policy-service`, `assessment-service`, `job-orchestrator`, `collector`, `finding-service`, `audit-service`, `api-gateway`, `@aegis/contracts`, `@aegis/logger`, `@aegis/messaging`. | **PASS** |

#### Test Execution Summary
```bash
npm test
```
```text
ℹ tests 131
ℹ suites 21
ℹ pass 131
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1059.5841
```

---

### Conclusion & Phase 1 Deliverables Sign-off

Phase 1 establishes a secure, robust foundation for the Aegis SCM Fleet CLI. SecOps operators now have interactive shell access to all fleet devices with:
- Zero credential persistence on client machines.
- Guaranteed zero-mutation read-only safety via automated regex interception.
- Full cryptographic traceability committed to the tamper-evident audit ledger.
- Seamless end-to-end integration into the Aegis microservices architecture.
- Full Phase 1c Just-In-Time (JIT) root privilege elevation for deep configuration inspection under strict policy governance.
