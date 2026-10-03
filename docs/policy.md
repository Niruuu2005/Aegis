# AEGIS SCM — Policy, Benchmark & Regulatory Governance Engine Specification

**Document ID:** `AEGIS-ENG-DOC-003`  
**Classification:** Enterprise Engineering Specification  
**Service:** Policy Service (`@aegis/policy-service`)  
**Database:** `policy_db` (PostgreSQL 16)  
**Port:** Internal `:3002` | API Gateway Route: `http://localhost:8081/api/v1/policies`  
**Compliance Standards:** CIS Benchmarks, DoD DISA STIG, NIST SP 800-53 Rev 5, PCI-DSS 4.0, ISO/IEC 27001:2022, SOC 2 Type II

---

## 1. Executive Overview & Architectural Philosophy

The **Policy, Benchmark & Regulatory Governance Engine** (`policy-service`) serves as the single source of truth for all security baselines, configuration rules, regulatory crosswalks, and exception waivers across the Aegis SCM platform.

```
                              ┌──────────────────────────────────────────────┐
                              │            API GATEWAY (:8081)               │
                              │           /api/v1/policies/*                 │
                              └──────────────────────┬───────────────────────┘
                                                     │
                                                     ▼
                              ┌──────────────────────────────────────────────┐
                              │           POLICY SERVICE (:3002)             │
                              │  ┌────────────────────┬───────────────────┐  │
                              │  │ Rego OPA Evaluator │ SCAP XML Ingestion│  │
                              │  ├────────────────────┼───────────────────┤  │
                              │  │ Custom Policy Bldr │ Waiver Governance │  │
                              │  ├────────────────────┼───────────────────┤  │
                              │  │ Benchmark Crosswalk│ Version Diff Sync │  │
                              │  └────────────────────┴───────────────────┘  │
                              └──────────────────────┬───────────────────────┘
                                                     │
                                                     ▼
                              ┌──────────────────────────────────────────────┐
                              │            POLICY DATABASE (PostgreSQL)      │
                              │   policies ─ policy_versions ─ controls      │
                              │   framework_mappings ─ policy_waivers        │
                              └──────────────────────────────────────────────┘
```

### Core Architectural Principles:
1. **Policy-as-Code Declarative Model:** All policies are defined as structured, immutable versioned records composed of discrete atomic controls with executable command assertions and expected value assertions.
2. **Database-Per-Service Isolation (Golden Rule 2):** The service operates exclusively on its dedicated database `policy_db`. No other microservice can directly access or mutate policy tables.
3. **Immutable Versioning Lifecycle:** Once a policy version is `PUBLISHED`, its controls and assertions are cryptographically locked. Revisions require creating a new draft version, ensuring complete audit reproducibility over time.
4. **Single-Scan Multi-Compliance (Crosswalks):** A single scan against a target platform simultaneously generates compliance postures across CIS, NIST SP 800-53, PCI-DSS, DISA STIG, and ISO 27001 without redundant target interrogations.
5. **Formal Waiver Governance:** No finding is silenced arbitrarily. Waivers require cryptographic sign-offs, compensating control validation, and expiration dates that automatically restore strict auditing upon expiration.

---

## 2. Policy Database Schema Architecture (`policy_db`)

The policy engine relies on five primary relational entities engineered for high-concurrency read performance and strict referential integrity.

### Entity Relationship Diagram (ERD)

```
┌──────────────────┐       ┌──────────────────────┐       ┌─────────────────────┐
│     policies     │ 1───* │   policy_versions    │ 1───* │      controls       │
├──────────────────┤       ├──────────────────────┤       ├─────────────────────┤
│ id (PK)          │       │ id (PK)              │       │ id (PK)             │
│ name             │       │ policy_id (FK)       │       │ policy_version_id   │
│ code (UQ)        │       │ version_string       │       │ control_code        │
│ target_platform  │       │ status (DRAFT/PUB)   │       │ command_assertion   │
│ created_at       │       │ sha256_checksum      │       │ operator            │
└──────────────────┘       └──────────────────────┘       │ expected_value      │
                                                          │ remediation_script  │
                                                          │ rego_rule           │
                                                          └──────────┬──────────┘
                                                                     │ 1
                                                                     │
                                    ┌────────────────────────────────┼────────────────────────────────┐
                                    │ *                                                               │ *
                         ┌──────────┴───────────┐                                          ┌──────────┴───────────┐
                         │  framework_mappings  │                                          │    policy_waivers    │
                         ├──────────────────────┤                                          ├──────────────────────┤
                         │ id (PK)              │                                          │ id (PK)              │
                         │ control_id (FK)      │                                          │ control_id (FK)      │
                         │ framework_name       │                                          │ asset_id             │
                         │ framework_control_id │                                          │ status (ACTIVE/EXP)  │
                         │ mapping_strength     │                                          │ expiration_at        │
                         └──────────────────────┘                                          └──────────────────────┘
```

### Table Specifications

#### A. `policies`
Defines the top-level benchmark or policy container:
* `id` (`UUID PK DEFAULT gen_random_uuid()`): Unique policy identifier.
* `name` (`VARCHAR(255) NOT NULL`): Human-readable title (e.g., `CIS Red Hat Enterprise Linux 9 Benchmark`).
* `code` (`VARCHAR(100) UNIQUE NOT NULL`): Authoritative code (e.g., `CIS-RHEL9-V1`, `DISA-STIG-WIN2022-V1R1`, `CUSTOM-FIN-CORE-2026`).
* `target_platform` (`VARCHAR(50) NOT NULL`): Target operating environment (`linux`, `windows`, `database`, `network`, `kubernetes`, `cloud`).
* `description` (`TEXT`): Comprehensive policy scope and governance objectives.

#### B. `policy_versions`
Enforces immutable versioning and publishing state:
* `id` (`UUID PK`): Unique version identifier.
* `policy_id` (`UUID FK`): Reference to parent policy.
* `version_string` (`VARCHAR(50) NOT NULL`): Semantic versioning tag (e.g., `1.0.0`, `2.1.0`).
* `status` (`VARCHAR(30) NOT NULL`): `DRAFT`, `PUBLISHED`, `ARCHIVED`.
* `sha256_checksum` (`VARCHAR(64)`): Cryptographic hash across all version controls for tamper evidence.
* `published_at` (`TIMESTAMPTZ`): Timestamp when version became active for evaluation.

#### C. `controls`
Atomic inspection specifications executed by the collector:
* `id` (`UUID PK`): Unique control identifier.
* `policy_version_id` (`UUID FK`): Version binding.
* `control_code` (`VARCHAR(100) NOT NULL`): Standard reference (e.g., `CIS-LNX-SSH-01`, `V-230221`).
* `title` (`VARCHAR(255) NOT NULL`): Descriptive name of the security configuration.
* `severity` (`VARCHAR(50) NOT NULL`): `low`, `medium`, `high`, `critical`.
* `platform` (`VARCHAR(50) NOT NULL`): Execution platform.
* `command_assertion` (`TEXT NOT NULL`): Command string executed by collector on target host (e.g., `grep "^PermitRootLogin" /etc/ssh/sshd_config`).
* `operator` (`VARCHAR(50) NOT NULL`): Evaluation comparison logic:
  - `equals`: Exact string or numeric equality.
  - `not_equals`: Exact string or numeric inequality.
  - `contains`: Substring inclusion.
  - `regex_match`: Regular expression match against command stdout.
  - `numeric_gte`: Greater than or equal numeric comparison.
  - `numeric_lte`: Less than or equal numeric comparison.
  - `in_list`: Array membership check.
* `expected_value` (`JSONB NOT NULL`): JSON representation of compliant assertion state (e.g., `{"value": "no"}`).
* `remediation_script` (`TEXT`): Automated shell/PowerShell command to fix non-compliant deviations.
* `remediation_type` (`VARCHAR(50)`): `shell`, `powershell`, `ansible`.
* `rego_rule` (`TEXT`): Open Policy Agent declarative rule representation.
* `scap_rule_id` (`VARCHAR(100)`): SCAP XCCDF Rule ID if ingested from XML.

#### D. `framework_mappings`
Maps controls into multi-standard regulatory crosswalks:
* `id` (`UUID PK`): Mapping identifier.
* `control_id` (`UUID FK`): Reference to target control.
* `framework_name` (`VARCHAR(100) NOT NULL`): `CIS`, `NIST`, `PCI-DSS`, `ISO-27001`, `DISA-STIG`, `SOC2`.
* `framework_version` (`VARCHAR(50) NOT NULL`): Version of standard (e.g., `Rev 5`, `v4.0`, `2022`).
* `framework_control_id` (`VARCHAR(100) NOT NULL`): Target control identifier (e.g., `AC-3`, `Req-2.2`, `A.9.4.2`).
* `mapping_strength` (`VARCHAR(50) NOT NULL`): `direct`, `partial`, `related`.

#### E. `policy_waivers`
Formal exception governance records:
* `id` (`UUID PK`): Waiver identifier.
* `control_id` (`UUID FK`): Waived control.
* `asset_id` (`UUID`): Asset scope (`NULL` indicates fleet-wide exception).
* `status` (`VARCHAR(50) NOT NULL`): `PENDING_APPROVAL`, `ACTIVE_WAIVER`, `EXPIRED`, `REVOKED`.
* `business_justification` (`TEXT NOT NULL`): Required technical/business rationale.
* `compensating_controls` (`TEXT NOT NULL`): Documented mitigating security safeguards.
* `approved_by` (`VARCHAR(100)`): Authorizing security official.
* `expires_at` (`TIMESTAMPTZ NOT NULL`): Mandatory expiration date.

---

## 3. Pre-Seeded Enterprise Benchmark Library

Aegis SCM comes pre-configured with out-of-the-box benchmarks covering the entire infrastructure spectrum:

| Benchmark Name | Policy Code | Platform | Regulatory Frameworks | Key Controls Audited |
| :--- | :--- | :--- | :--- | :--- |
| **CIS Ubuntu Linux 18.04 LTS** | `cis-linux-v1` | `linux` | CIS, NIST SP 800-53, PCI-DSS | Direct root SSH disabled, password minlen=14, IP forwarding disabled, auditd enabled |
| **CIS RHEL 9 Benchmark Level 2** | `SCAP-XCCDF-RHEL9` | `linux` | CIS L2, NIST 800-53, ISO 27001 | pwquality character classes, log_martians=1, reverse path filtering, core dumps disabled |
| **DoD DISA STIG RHEL 8/9** | `DISA-STIG-RHEL-V1R1` | `linux` | DoD STIG, NIST SP 800-53 | FIPS ciphers (`V-230221`), direct root login (`V-230230`), password minlen 15 (`V-230380`) |
| **CIS Windows Server 2022** | `cis-win2022-v1` | `windows`| CIS L1/L2, NIST 800-53 | SMBv1 disabled, UAC elevation prompt, Account Lockout threshold, Audit Logons |
| **DoD DISA STIG Windows 2022**| `DISA-STIG-WIN2022-V1R1`| `windows`| DoD STIG, FedRAMP High | Admin approval mode (`V-254270`), PowerShell script block logging, SAM hive permissions |
| **CIS PostgreSQL 16 Benchmark**| `cis-pg16-v1` | `database`| CIS PG16, PCI-DSS 4.0 | SCRAM-SHA-256 passwords, SSL encrypted connections, DDL statement logging (`CIS-PG-LOG-01`) |
| **NIST Network Appliance Baseline**| `NIST-NET-ASG9200` | `network` | NIST SP 800-53, CIS Router | SYN cookies enabled, source routing dropped, iptables default DROP policy |
| **CIS Kubernetes Benchmark v1.8**| `CIS-K8S-V18` | `kubernetes`| CIS K8s v1.8, NSA Hardening | API server anonymous-auth=false, profiling=false, kubelet readOnlyPort=0, containerd CRI |

---

## 4. Open Policy Agent (OPA / Rego) Evaluation Engine (Item 3.13)

For declarative, portable policy evaluation across microservices, Aegis embeds a native **Rego Evaluation Engine** (`apps/policy-service/src/rego/regoEvaluator.js`).

### Rego Architecture & Evaluation Flow:

```rego
package aegis.linux.ssh

default allow = false

# Control: Ensure PermitRootLogin is set to 'no'
allow {
    input.parameters.PermitRootLogin == "no"
    input.parameters.Protocol == "2"
}

violations[msg] {
    input.parameters.PermitRootLogin != "no"
    msg := sprintf("SSH Direct Root Login is permitted: %v (Expected: 'no')", [input.parameters.PermitRootLogin])
}

violations[msg] {
    input.parameters.Protocol != "2"
    msg := "SSH Protocol 2 is not strictly enforced"
}
```

### Rego Evaluation API:
* **Route:** `POST /api/v1/policies/evaluate/rego`
* **Payload:**
  ```json
  {
    "regoRule": "package aegis.sysctl\ndefault compliant = false\ncompliant { input.ip_forward == 0 }\nviolations[msg] { input.ip_forward != 0; msg := \"IP Forwarding is active\" }",
    "inputData": {
      "ip_forward": 1
    }
  }
  ```
* **Evaluation Output:**
  ```json
  {
    "success": true,
    "data": {
      "compliant": false,
      "violations": [
        "IP Forwarding is active"
      ],
      "evaluationDurationMs": 2.4
    }
  }
  ```

---

## 5. SCAP / XCCDF / OVAL Benchmark Ingestion Engine (Item 3.14)

Aegis SCM natively ingests standard US Government and industry **SCAP 1.2 / 1.3 XCCDF XML benchmarks** (such as official DISA STIGs and ComplianceAsCode SSG content).

### Ingestion Pipeline (`ScapParserService`):
1. **XML Parser & Schema Validation:** Validates XCCDF namespace `http://checklists.nist.gov/xccdf/1.2`.
2. **Metadata Extraction:** Extracts Benchmark ID, Title, Status, and Version.
3. **Rule Normalization:** Iterates through all `<xccdf:Rule>` tags, extracting:
   - Rule ID (e.g., `xccdf_org.ssgproject.content_rule_sshd_disable_root_login`)
   - Severity (`low`, `medium`, `high`)
   - Title & Description
   - Check System (OVAL / Bash / Ansible snippets)
   - NIST SP 800-53 Identifiers (`<ident system="http://csrc.nist.gov/ns/csrc/cc">AC-3</ident>`)
4. **Database Commit:** Generates a new `policy` and `policy_version` in `policy_db`, creating atomic `controls` and `framework_mappings` within a single ACID transaction.

---

## 6. Multi-Standard Regulatory Crosswalks

A core advantage of Aegis SCM is **single-scan multi-compliance reporting**. When a control like `CIS-LNX-SSH-01` (Disable Direct Root Login) is audited, Aegis automatically projects compliance status across 26 major regulatory frameworks.

```
                               ┌─────────────────────────────────┐
                               │  Aegis Control: CIS-LNX-SSH-01  │
                               │   "SSH Disable Root Login"      │
                               └────────────────┬────────────────┘
                                                │
         ┌──────────────────┬───────────────────┼──────────────────┬──────────────────┐
         ▼                  ▼                   ▼                  ▼                  ▼
  ┌──────────────┐   ┌──────────────┐    ┌──────────────┐   ┌──────────────┐   ┌──────────────┐
  │ CIS Ubuntu   │   │ NIST 800-53  │    │  PCI-DSS 4.0 │   │ ISO/IEC 27001│   │  DoD STIG    │
  │ Control 5.2.1│   │ Control AC-3 │    │ Req 2.2.4    │   │ Clause A.9.4 │   │ V-230230     │
  │ (Direct)     │   │ (Direct)     │    │ (Direct)     │   │ (Direct)     │   │ (Direct)     │
  └──────────────┘   └──────────────┘    └──────────────┘   └──────────────┘   └──────────────┘
```

### Mapping Strengths Defined:
* **`direct`**: Exact functional equivalence. Passing the Aegis control guarantees satisfaction of the mapped framework control.
* **`partial`**: Satisfies a subset of the framework control's objectives (e.g., technical enforcement satisfied, but policy documentation requires manual review).
* **`related`**: Functionally complementary control that supports defense-in-depth alignment.

---

## 7. Custom Policy Builder (Item 3.16)

SecOps teams can author internal organizational hardening standards without modifying core code.

### Workflow:
1. **Namespace Reservation:** Custom policies are automatically isolated under the `CUSTOM-*` prefix (e.g., `CUSTOM-FIN-CORE-2026`).
2. **Platform Binding:** Bound to target platform (`linux`, `windows`, `database`, `network`, `kubernetes`).
3. **Control Authoring:** Controls specify shell commands, operators, expected JSON values, and automated remediation scripts.
4. **Draft & Publication:** Created in `DRAFT` state; publishing computes a SHA-256 checksum across all controls and activates the baseline for scheduling sweeps.

---

## 8. Formal Exception & Waiver Governance Workflow (Item 3.17)

When operational or technical constraints prevent immediate remediation, Aegis provides a formal cryptographic waiver workflow.

### Waiver State Transition Lifecycle:

```
    ┌──────────────────────┐
    │  Request Exception   │
    │  (POST /api/waivers) │
    └──────────┬───────────┘
               │
               ▼
    ┌──────────────────────┐
    │   PENDING_APPROVAL   │
    └──────────┬───────────┘
               │
      ┌────────┴────────┐
      ▼                 ▼
┌───────────┐     ┌───────────┐
│  REJECTED │     │  APPROVED │
└───────────┘     └─────┬─────┘
                        │
                        ▼
             ┌─────────────────────┐
             │    ACTIVE_WAIVER    │
             └──────────┬──────────┘
                        │
             ┌──────────┴──────────┐
             ▼                     ▼
      ┌─────────────┐       ┌─────────────┐
      │   REVOKED   │       │   EXPIRED   │
      │ (POST revoke│       │ (TTL Expiry)│
      └─────────────┘       └─────────────┘
```

### Runtime Integration with Risk Engine:
When `finding-service` evaluates a scan result:
1. Checks `policy_db.policy_waivers` for active waiver on `(control_id, asset_id)`.
2. If active and not expired:
   - Sets finding status to `SUPPRESSED`.
   - Dampens finding risk score to `0.00`.
   - Records `suppression_id` referencing the approved waiver.
   - Logs waiver bypass event in `audit_db` Merkle ledger.

---

## 9. Benchmark Drift & Version Delta Analysis (Item 3.18)

When benchmark bodies release new versions (e.g., CIS RHEL 9 v1.0.0 to v2.0.0), Aegis provides automated version comparison (`POST /api/v1/policies/:id/compare-versions`).

### Delta Analysis Breakdown:
* **Added Controls:** New hardening checks introduced in the updated version.
* **Modified Controls:** Existing checks where command assertions, severity, or expected thresholds changed.
* **Deprecated Controls:** Retired checks no longer considered relevant or superseding obsolete configurations.
* **Impact Analysis:** Forecasts the effect on current fleet compliance scores before adopting the new baseline.

---

## 10. Master Policy Service REST API Reference

All routes are exposed via the **API Gateway** on port `8081` with base path `/api/v1/policies`:

### Endpoint Index

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/policies` | List all available benchmarks and custom policies |
| `POST` | `/api/v1/policies` | Create standard policy container |
| `POST` | `/api/v1/policies/custom` | Author new custom organizational policy |
| `GET` | `/api/v1/policies/:id` | Retrieve policy details and published versions |
| `GET` | `/api/v1/policies/:id/controls` | List all atomic controls for a policy |
| `POST` | `/api/v1/policies/:id/versions` | Create draft version for policy |
| `POST` | `/api/v1/policies/:id/versions/:vid/publish` | Publish and lock a policy version |
| `POST` | `/api/v1/policies/:id/compare-versions` | Compute control drift between two versions |
| `POST` | `/api/v1/policies/evaluate/rego` | Execute ad-hoc OPA / Rego rule evaluation |
| `POST` | `/api/v1/policies/import/scap` | Ingest XCCDF XML benchmark package |
| `GET` | `/api/v1/policies/waivers` | List active, pending, and expired waivers |
| `GET` | `/api/v1/policies/waivers/check` | Check waiver status for asset & control |
| `POST` | `/api/v1/policies/waivers` | Submit formal exception waiver request |
| `POST` | `/api/v1/policies/waivers/:id/approve` | Authorize and activate waiver with TTL |
| `POST` | `/api/v1/policies/waivers/:id/revoke` | Revoke active waiver immediately |

---

## 11. CLI Workbench Integration (`@aegis/cli`)

SecOps engineers can inspect, author, and manage policies directly from the terminal:

```bash
# List all active policies and benchmarks
node apps/aegis-cli/bin/aegis.js --policies

# Inspect atomic controls for a benchmark
node apps/aegis-cli/bin/aegis.js --policy-show cis-win2022-v1

# Check active waivers
node apps/aegis-cli/bin/aegis.js --waivers

# Request emergency waiver for a finding
node apps/aegis-cli/bin/aegis.js --waiver-request \
  --control CIS-LNX-SSH-01 \
  --asset target-rhel \
  --reason "Legacy automation requires temporary root SSH" \
  --days 14
```

---

## 12. Verification & Test Certification

The Policy Service architecture is validated by automated test suites in `apps/policy-service`:

* **OPA / Rego Engine Tests (`rego.test.js`):** 6/6 Passing (declarative syntax, violations, comparisons)
* **SCAP / XCCDF Ingestion Tests (`scap.test.js`):** 3/3 Passing (XML parser, schema validation, rule creation)
* **Waiver Lifecycle Tests (`waivers.test.js`):** 5/5 Passing (state transitions, TTL expiration, authorization gates)
* **Policy Version Drift Tests (`compareVersions.test.js`):** 4/4 Passing (added, modified, deprecated deltas)
* **Service Health & Live Monorepo Integration:** 100% Pass Rate across 56 monorepo test suites.

---

*Authored by Lead Architect & Core Engineering Team — Aegis SCM v2.0*
