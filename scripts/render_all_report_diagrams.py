import subprocess
import os
import time
from PIL import Image, ImageChops

REPO_ROOT = r'd:\Aegis SCM'
DOCS_DIR = os.path.join(REPO_ROOT, 'docs')
DIAGRAMS_DIR = os.path.join(DOCS_DIR, 'diagrams')
VENDOR_MERMAID = os.path.join(REPO_ROOT, 'scripts', 'vendor', 'mermaid.min.js')
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'

os.makedirs(DIAGRAMS_DIR, exist_ok=True)

with open(VENDOR_MERMAID, 'r', encoding='utf-8') as f:
    mermaid_js = f.read()

def render_and_crop(mermaid_code, out_png, target_width=3200, window_w=5000, window_h=4000):
    html = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  body {{
    background: #ffffff;
    margin: 0;
    padding: 40px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  }}
  .mermaid {{
    width: {target_width}px;
    display: block;
    background: #ffffff;
  }}
  .mermaid svg {{
    max-width: none !important;
    width: 100% !important;
    height: auto !important;
  }}
</style>
<script>{mermaid_js}</script>
</head>
<body>
<div class="mermaid">
{mermaid_code}
</div>
<script>
  mermaid.initialize({{
    startOnLoad: false,
    theme: 'default',
    flowchart: {{ useMaxWidth: false, htmlLabels: true }},
    themeVariables: {{
      fontFamily: '-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif',
      fontSize: '18px',
      primaryColor: '#eef2ff',
      primaryBorderColor: '#4f46e5',
      primaryTextColor: '#1e1b4b',
      lineColor: '#334155',
      secondaryColor: '#f0fdf4',
      tertiaryColor: '#f8fafc'
    }},
    securityLevel: 'loose'
  }});
  mermaid.run();
</script>
</body>
</html>"""

    temp_html = out_png.replace('.png', '.html')
    with open(temp_html, 'w', encoding='utf-8') as f:
        f.write(html)

    abs_html = os.path.abspath(temp_html)
    cmd = [
        CHROME,
        '--headless=new',
        '--disable-gpu',
        '--force-device-scale-factor=1.5',
        '--virtual-time-budget=8000',
        f'--window-size={window_w},{window_h}',
        f'--screenshot={out_png}',
        abs_html
    ]
    subprocess.run(cmd, check=True)
    time.sleep(0.5)

    if os.path.exists(out_png):
        im = Image.open(out_png).convert('RGB')
        bg = Image.new('RGB', im.size, (255, 255, 255))
        diff = ImageChops.difference(im, bg)
        bbox = diff.getbbox()
        if bbox:
            pad = 35
            crop_box = (
                max(0, bbox[0] - pad),
                max(0, bbox[1] - pad),
                min(im.width, bbox[2] + pad),
                min(im.height, bbox[3] + pad)
            )
            cropped = im.crop(crop_box)
            cropped.save(out_png, 'PNG', optimize=True)
            print(f"Generated: {os.path.basename(out_png)} ({cropped.size[0]}x{cropped.size[1]}, {os.path.getsize(out_png)} bytes)")
        else:
            print(f"Generated (no crop): {out_png}")

diagrams = {}

# 1. Figure 4.1: High-Level System Architecture & Operational Boundary
diagrams['fig4_1_system_overview.png'] = """graph TB
    subgraph EnterpriseClients["Enterprise Clients & Consumers"]
        SECOPS["SecOps Engineers & Admins<br/>React Web UI :3000"]
        CLI_USER["Security Operators & Auditors<br/>@aegis/cli Workbench"]
        CICD["CI/CD Compliance Gate<br/>GitLab / GitHub Actions"]
        ITSM["Enterprise ITSM / SIEM<br/>ServiceNow, Jira, ArcSight CEF"]
    end

    subgraph IngressGateway["API Ingress & Policy Enforcement"]
        GATEWAY["AEGIS API Gateway (:8081)<br/>JWT Auth / RBAC & ABAC / Rate Limiter / W3C Tracing"]
    end

    subgraph ControlPlane["AEGIS Control Plane (Domain Microservices)"]
        ASSET_SVC["Asset Service (:3001)<br/>Inventory, Zones, Tiers, CSPM, CMDB Sync"]
        POLICY_SVC["Policy Service (:3002)<br/>CIS / DISA STIG / OPA Rego / SCAP / Waivers"]
        ASSESS_SVC["Assessment Service (:3003)<br/>Cron Scheduler & Target-to-Policy Mapping"]
        FINDING_SVC["Finding Service (:3006)<br/>Drift Engine, Attack Paths, eBPF Watcher, Suppressions"]
        REMED_SVC["Remediation Service (:3008)<br/>Dual-Custodian Multi-Sig, Canary Rollout, Change Freeze"]
        AUDIT_SVC["Audit Service (:3007)<br/>Immutable Ledger, RFC 3161 TSA, Merkle Root Anchor"]
    end

    subgraph OrchestrationBroker["Asynchronous Message Plane"]
        ORCH["Job Orchestrator (:3004)<br/>Lease Manager, ZoneRouter, Subnet Bandwidth Limiter"]
        RABBIT["RabbitMQ Message Broker (:5672)<br/>Exchange: scm.direct | Queues: scan.jobs, remediate.jobs"]
    end

    subgraph DataStorage["Dedicated Isolated Databases & Security Vault"]
        VAULT["HashiCorp Vault (:8200)<br/>Dynamic Ephemeral Secrets & AppRole Auth"]
        ASSET_DB[("asset_db<br/>(PostgreSQL)")]
        POLICY_DB[("policy_db<br/>(PostgreSQL)")]
        ASSESS_DB[("assessment_db<br/>(PostgreSQL)")]
        FINDING_DB[("finding_db<br/>(PostgreSQL)")]
        REMED_DB[("remediation_db<br/>(PostgreSQL)")]
        AUDIT_DB[("audit_db<br/>(SHA-256 Ledger)")]
    end

    subgraph ExecutionPlane["Execution Plane (Zero-Mutation Collectors)"]
        COLLECTOR["AEGIS Collector (:3005)<br/>Unprivileged Worker (USER 10001:10001)<br/>SSH2 & WinRM WS-Man Adapters"]
    end

    subgraph ManagedTargets["Managed Distributed Infrastructure Fleet"]
        LINUX["Linux Fleet (Ubuntu, RHEL 8/9)<br/>OpenSSH Server :2222"]
        WINDOWS["Windows Server Fleet (2016-2022)<br/>WinRM HTTP:5985 / HTTPS:5986"]
        K8S["Kubernetes Nodes & Clusters<br/>API Daemon & CRI-O Specs"]
        CLOUD["Cloud Infrastructure<br/>AWS EC2, Azure VM, GCP Compute"]
    end

    EnterpriseClients -->|"HTTPS / REST / W3C Trace"| GATEWAY
    GATEWAY --> ASSET_SVC
    GATEWAY --> POLICY_SVC
    GATEWAY --> ASSESS_SVC
    GATEWAY --> FINDING_SVC
    GATEWAY --> REMED_SVC
    GATEWAY --> AUDIT_SVC

    ASSET_SVC --- ASSET_DB
    POLICY_SVC --- POLICY_DB
    ASSESS_SVC --- ASSESS_DB
    FINDING_SVC --- FINDING_DB
    REMED_SVC --- REMED_DB
    AUDIT_SVC --- AUDIT_DB

    ASSESS_SVC -->|"1. Publish Scan Job"| RABBIT
    REMED_SVC -->|"Publish Remediation Job"| RABBIT
    RABBIT -->|"2. Lease Job"| ORCH
    ORCH -->|"3. Zone-Aware Dispatch"| COLLECTOR

    COLLECTOR -.->|"4. Resolve Ephemeral Secret"| VAULT
    COLLECTOR -->|"5. Outbound Read-Only Inspection"| ManagedTargets
    COLLECTOR -->|"6. Structured Evidence & SHA-256 Hashing"| FINDING_SVC
    FINDING_SVC -->|"7. Emit Findings & Drift Records"| AUDIT_SVC
"""

# 2. Figure 5.1: Layered Microservices Architecture
diagrams['fig5_1_layered_microservices.png'] = """graph TB
    subgraph PresentationLayer["1. Presentation & Operator Layer"]
        REACT["React 18 Management Portal<br/>Vite / Tailwind / Lucide Icons"]
        CLI["Aegis Interactive CLI<br/>Commander.js / Blessed / Readline"]
        SDK["Enterprise REST Client / SDK<br/>OpenAPI 3.0 / Axios / W3C Traceparent"]
    end

    subgraph GatewayLayer["2. API Gateway & Security Perimeter Layer"]
        GW["Express API Gateway (:8081)<br/>JWT Bearer Verification | Rate Limiting (100 req/min)<br/>RBAC/ABAC Gate | Correlation ID Generator | Request Logger"]
    end

    subgraph BusinessLogicLayer["3. Domain Microservices Layer (Control Plane)"]
        ASSET["Asset Inventory Service (:3001)"]
        POLICY["Policy & Benchmark Service (:3002)"]
        ASSESSMENT["Assessment Orchestration Service (:3003)"]
        ORCHESTRATOR["Job Orchestrator Service (:3004)"]
        FINDING["Finding & Drift Engine (:3006)"]
        AUDIT["Immutable Audit Service (:3007)"]
        REMEDIATION["Closed-Loop Remediation Service (:3008)"]
    end

    subgraph AsyncMessagingLayer["4. Asynchronous Messaging & Event Fabric"]
        RABBITMQ["RabbitMQ 3.12 AMQP Broker<br/>Direct & Topic Exchanges | Dead Letter Queues"]
        REDIS["Redis 7 In-Memory Cache<br/>Job Locks, Distributed Semaphores & Session Cache"]
    end

    subgraph SecretIdentityLayer["5. Zero-Trust Security & Identity Infrastructure"]
        VAULT_SRV["HashiCorp Vault 1.15<br/>KV v2 Secret Engine | AppRole Auth | Ephemeral Tokens"]
        KEYCLOAK["Enterprise IdP (OIDC / SAML)<br/>Okta / Entra ID / Keycloak"]
    end

    subgraph DataPersistenceLayer["6. Data Persistence Layer (Database-per-Service)"]
        DB1[("asset_db<br/>PostgreSQL 16")]
        DB2[("policy_db<br/>PostgreSQL 16")]
        DB3[("assessment_db<br/>PostgreSQL 16")]
        DB4[("finding_db<br/>PostgreSQL 16")]
        DB5[("audit_db<br/>PostgreSQL 16")]
        DB6[("remediation_db<br/>PostgreSQL 16")]
    end

    subgraph TargetCollectorLayer["7. Execution Plane Layer (Isolated Workers)"]
        COLLECTOR_WORKER["AEGIS Collector Worker (:3005)<br/>Outbound-Only SSH2 & WinRM WS-Management<br/>Zero-Mutation Enforcer | AST Parser"]
        TARGETS["Heterogeneous Target Fleet<br/>Linux / Windows / K8s / Cloud / Network Devices"]
    end

    PresentationLayer -->|"HTTPS / REST"| GatewayLayer
    GatewayLayer --> BusinessLogicLayer
    GatewayLayer -.->|"Token Validation"| KEYCLOAK

    BusinessLogicLayer --> AsyncMessagingLayer
    BusinessLogicLayer --> SecretIdentityLayer
    BusinessLogicLayer --> DataPersistenceLayer

    AsyncMessagingLayer --> TargetCollectorLayer
    TargetCollectorLayer -.->|"Ephemeral Credentials"| VAULT_SRV
    TargetCollectorLayer -->|"Read-Only Probes"| TARGETS
"""

# 3. Figure 6.1: Use Case Diagram
diagrams['fig6_1_use_case_diagram.png'] = """graph LR
    subgraph SystemActors["System Actors"]
        SECOPS["SecOps Engineer"]
        AUDITOR["Compliance Auditor"]
        ADMIN["Platform Administrator"]
        CICD["CI/CD Pipeline"]
        TARGET["Target Infrastructure"]
    end

    subgraph AegisBoundary["AEGIS SCM Platform Boundary"]
        UC1(["UC-01: Discover & Manage Asset Fleet"])
        UC2(["UC-02: Author & Ingest Compliance Policies"])
        UC3(["UC-03: Schedule & Trigger Compliance Scans"])
        UC4(["UC-04: Evaluate Configuration Drift & Risk"])
        UC5(["UC-05: Analyze Attack Paths & Toxic Combos"])
        UC6(["UC-06: Interactive Read-Only Shell Inspection"])
        UC7(["UC-07: JIT Privilege Elevation for Deep Audit"])
        UC8(["UC-08: Execute Closed-Loop Remediation"])
        UC9(["UC-09: Dual-Custodian Multi-Sig Approval"])
        UC10(["UC-10: Verify Cryptographic Audit Ledger"])
        UC11(["UC-11: Generate Compliance Attestation Report"])
        UC12(["UC-12: Synchronize Bi-Directional CMDB"])
    end

    SECOPS --> UC1
    SECOPS --> UC3
    SECOPS --> UC4
    SECOPS --> UC6
    SECOPS --> UC7
    SECOPS --> UC8

    AUDITOR --> UC4
    AUDITOR --> UC5
    AUDITOR --> UC10
    AUDITOR --> UC11

    ADMIN --> UC1
    ADMIN --> UC2
    ADMIN --> UC9
    ADMIN --> UC12

    CICD --> UC3
    CICD --> UC4

    UC6 -.->|"targets"| TARGET
    UC8 -.->|"configures"| TARGET
    UC8 -.->|"requires"| UC9
    UC7 -.->|"elevates from"| UC6
    UC5 -.->|"enhances"| UC4
"""

# 4. Figure 6.2: Core Domain Class Diagram
diagrams['fig6_2_domain_class_diagram.png'] = """classDiagram
    class Asset {
        +UUID id
        +String hostname
        +String ipAddress
        +String osType
        +String osVersion
        +String networkZone
        +String criticalityTier
        +String vaultSecretPath
        +JSON platformMetadata
        +register()
        +updateStatus()
        +prune()
    }

    class Policy {
        +UUID id
        +String code
        +String name
        +String benchmarkType
        +String version
        +Boolean isActive
        +addControl()
        +evaluateAgainstAsset()
    }

    class Control {
        +UUID id
        +UUID policyId
        +String controlNumber
        +String title
        +String severity
        +String expectedState
        +JSON checkScript
        +JSON remediationScript
        +validateEvidence()
    }

    class AssessmentJob {
        +UUID id
        +UUID assetId
        +UUID policyId
        +String status
        +Timestamp scheduledAt
        +Timestamp startedAt
        +Timestamp completedAt
        +dispatch()
        +complete()
    }

    class Finding {
        +UUID id
        +UUID assessmentJobId
        +UUID assetId
        +UUID controlId
        +String status
        +String severity
        +Float calculatedRiskScore
        +JSON actualEvidence
        +Timestamp resolvedAt
        +calculateRisk()
        +transitionState()
    }

    class RemediationPlan {
        +UUID id
        +UUID findingId
        +String strategy
        +String approvalState
        +List~UUID~ approverIds
        +String preflightHash
        +String rollbackPlan
        +submitApproval()
        +executeCanary()
        +verifyCompliance()
    }

    class AuditLedgerEntry {
        +UUID id
        +BigInt sequenceNumber
        +Timestamp timestamp
        +String eventType
        +String actorId
        +String correlationId
        +JSON eventPayload
        +String previousEntryHash
        +String currentHash
        +String rfc3161Token
        +computeSha256Hash()
        +verifyChainIntegrity()
    }

    Asset "1" --> "*" AssessmentJob : evaluated_by
    Policy "1" --> "*" Control : contains
    Policy "1" --> "*" AssessmentJob : applied_in
    AssessmentJob "1" --> "*" Finding : produces
    Control "1" --> "*" Finding : evaluates
    Finding "1" --> "0..1" RemediationPlan : remediated_by
    Finding "*" --> "1" Asset : belongs_to
    RemediationPlan --> AuditLedgerEntry : attests
    Finding --> AuditLedgerEntry : logs_state
    AssessmentJob --> AuditLedgerEntry : records_run
"""

# 5. Figure 6.3: Assessment & Remediation Sequence Diagram
diagrams['fig6_3_assessment_sequence.png'] = """sequenceDiagram
    autonumber
    actor SecOps as SecOps Operator
    participant GW as API Gateway (:8081)
    participant AssessSvc as Assessment Service (:3003)
    participant Broker as RabbitMQ Broker
    participant Orch as Job Orchestrator (:3004)
    participant Collector as Collector Worker (:3005)
    participant Vault as HashiCorp Vault (:8200)
    participant Target as Managed Target (SSH :2222)
    participant FindingSvc as Finding Service (:3006)
    participant AuditSvc as Audit Service (:3007)

    SecOps->>GW: POST /api/v1/scans (assetId, policyId)
    GW->>AssessSvc: Forward Scan Request with Correlation ID
    AssessSvc->>AssessSvc: Validate Scope & Resolve Policy Rules
    AssessSvc->>Broker: Publish Message: scan.jobs
    AssessSvc-->>GW: 202 Accepted (Scan Job Queued)
    GW-->>SecOps: Return Job ID & Tracking URL

    Broker->>Orch: Lease Scan Job Message
    Orch->>Orch: Bandwidth & Zone Semaphore Check
    Orch->>Collector: Dispatch Worker Task
    Collector->>Vault: GET AppRole Ephemeral Credentials (vault://...)
    Vault-->>Collector: Temporary Keypair / Password
    Collector->>Target: Establish Outbound SSH2 Session (Port 2222)
    Collector->>Target: Execute Zero-Mutation Inspection Commands
    Target-->>Collector: Command STDOUT & STDERR Streams
    Collector->>Collector: Compute SHA-256 Digest of Evidence & Zero Memory
    Collector->>FindingSvc: POST /api/v1/evidence (Job Evidence Payload)

    FindingSvc->>FindingSvc: Compare Evidence against Expected Baseline
    FindingSvc->>FindingSvc: Detect Drift & Compute Risk Score R(f)
    FindingSvc->>FindingSvc: Correlate Attack Paths & Toxic Combos
    FindingSvc->>AuditSvc: POST /api/v1/audit/events (Findings Discovered)
    AuditSvc->>AuditSvc: Append Entry & Re-calculate Merkle Hash Chain
    FindingSvc-->>SecOps: Push Notification / WebSocket Finding Alert
"""

# 6. Figure 6.4: Interactive Operator & JIT Elevation Activity Diagram
diagrams['fig6_4_activity_lifecycle.png'] = """stateDiagram-v2
    [*] --> FleetDiscovery: Launch aegis-cli
    FleetDiscovery --> PostureReview: Select Target Device
    PostureReview --> ConnectionPrompt: Review Posture & Configuration Snapshot
    ConnectionPrompt --> [*]: Abort Connection [n]
    ConnectionPrompt --> VaultResolution: Confirm Connection [Y]
    VaultResolution --> SessionInit: Ephemeral audit credentials loaded
    SessionInit --> SCMWorkbench: Secure transport established

    state SCMWorkbench {
        [*] --> CommandLoop
        CommandLoop --> SecurityGuardrail: Enter command
        SecurityGuardrail --> InterceptViolation: Denied write / chmod / delete / escalation
        InterceptViolation --> AuditLedger: Emit SCM_ACCESS_DENIED_VIOLATION
        InterceptViolation --> CommandLoop: Block command & display alert
        SecurityGuardrail --> MicroservicesScan: scan / inspect command
        SecurityGuardrail --> LiveShellExec: Allowed read-only command (cat, ls, sysctl)
        SecurityGuardrail --> ElevationGate: elevate command entered
        ElevationGate --> CommandLoop: Missing justification / denied policy
        ElevationGate --> JitVaultResolution: Business justification + Policy approval
        JitVaultResolution --> RootInspection: Ephemeral JIT root secret loaded
        RootInspection --> RootInspection: Deep read-only audit (/etc/shadow, audit logs)
        RootInspection --> CommandLoop: drop / exit command; zero JIT secret
        LiveShellExec --> CommandLoop
        MicroservicesScan --> CommandLoop
    }

    SCMWorkbench --> MemoryZeroing: Exit session
    MemoryZeroing --> AuditCommit: Emit SCM_OPERATOR_SESSION_TERMINATED
    AuditCommit --> [*]
"""

# 7. Figure 6.5: Data Flow Diagram (DFD Level 0 & Level 1)
diagrams['fig6_5_data_flow_diagram.png'] = """graph TB
    subgraph ExternalEntities["External Entities"]
        SECOPS_ENTITY["SecOps Operator"]
        TARGET_ENTITY["Target Infrastructure<br/>(Linux / Windows / K8s)"]
        VAULT_ENTITY["HashiCorp Vault"]
        SIEM_ENTITY["Enterprise SIEM / ITSM"]
    end

    subgraph DFD_Processes["AEGIS DFD Level 1 Core Processes"]
        P1["1.0<br/>Authenticate &<br/>Authorize Request"]
        P2["2.0<br/>Resolve Policy &<br/>Schedule Scan"]
        P3["3.0<br/>Orchestrate Job &<br/>Dispatch Worker"]
        P4["4.0<br/>Collect Target<br/>Evidence Ephemerally"]
        P5["5.0<br/>Evaluate Drift &<br/>Compute Risk Score"]
        P6["6.0<br/>Execute Closed-Loop<br/>Remediation Plan"]
        P7["7.0<br/>Notarize & Append<br/>Cryptographic Ledger"]
    end

    subgraph DataStores["Data Stores"]
        D1[("D1: asset_db")]
        D2[("D2: policy_db")]
        D3[("D3: assessment_db")]
        D4[("D4: finding_db")]
        D5[("D5: audit_db")]
        D6[("D6: remediation_db")]
    end

    SECOPS_ENTITY -->|"Credentials & Scan Commands"| P1
    P1 -->|"Authorized Context"| P2
    P2 <-->|"Read Baselines & Controls"| D2
    P2 <-->|"Query Asset Scope"| D1
    P2 -->|"Create Assessment Record"| D3
    P2 -->|"Scan Job Event"| P3
    
    P3 -->|"Dispatch Task"| P4
    P4 <-->|"Ephemeral Target Secrets"| VAULT_ENTITY
    P4 <-->|"Read-Only Inspection Commands"| TARGET_ENTITY
    P4 -->|"Raw Structured Evidence"| P5
    
    P5 <-->|"Historical Findings & Suppressions"| D4
    P5 -->|"Calculated Drifts & Findings"| D4
    P5 -->|"Drift Event Notification"| P6
    P5 -->|"Compliance State Change"| P7
    
    P6 <-->|"Approval & Verification Records"| D6
    P6 -->|"Remediation Command"| TARGET_ENTITY
    P6 -->|"Remediation Action Attestation"| P7
    
    P7 <-->|"Merkle Tree Chained Ledger"| D5
    P7 -->|"Attested CEF / Syslog Audit Stream"| SIEM_ENTITY
"""

# 8. Figure 6.6: System UML Component Diagram
diagrams['fig6_6_component_diagram.png'] = """graph TB
    subgraph UIComponent["UI & Client Components"]
        CLI_COMP["Component: @aegis/cli<br/>Interactive Workbench & Transport Client"]
        WEB_COMP["Component: @aegis/web-console<br/>React 18 SPA Management Portal"]
    end

    subgraph GatewayComponent["Edge Ingress Component"]
        GW_COMP["Component: api-gateway (:8081)<br/>Routing, JWT Auth, ABAC, Rate Limiting, W3C Tracing"]
    end

    subgraph CoreServices["Domain Microservice Components"]
        ASSET_COMP["Component: asset-service (:3001)"]
        POLICY_COMP["Component: policy-service (:3002)"]
        ASSESS_COMP["Component: assessment-service (:3003)"]
        ORCH_COMP["Component: job-orchestrator (:3004)"]
        FINDING_COMP["Component: finding-service (:3006)"]
        REMED_COMP["Component: remediation-service (:3008)"]
        AUDIT_COMP["Component: audit-service (:3007)"]
    end

    subgraph WorkerComponent["Execution Plane Component"]
        COLLECT_COMP["Component: collector (:3005)<br/>Outbound SSH2 & WinRM WS-Man Engine"]
    end

    subgraph SharedPackages["Monorepo Shared Libraries"]
        PKG_LOGGER["Package: @aegis/logger<br/>Winston JSON & OpenTelemetry Tracing"]
        PKG_COMMON["Package: @aegis/common<br/>Constants, Shared Enums & Schemas"]
    end

    CLI_COMP -->|"REST / JSON"| GW_COMP
    WEB_COMP -->|"REST / JSON"| GW_COMP

    GW_COMP --> ASSET_COMP
    GW_COMP --> POLICY_COMP
    GW_COMP --> ASSESS_COMP
    GW_COMP --> FINDING_COMP
    GW_COMP --> REMED_COMP
    GW_COMP --> AUDIT_COMP

    ASSESS_COMP -->|"AMQP Message"| ORCH_COMP
    ORCH_COMP -->|"HTTP Task Dispatch"| COLLECT_COMP
    COLLECT_COMP -->|"POST Evidence"| FINDING_COMP
    FINDING_COMP -->|"POST Drift Event"| AUDIT_COMP
    REMED_COMP -->|"POST Action Audit"| AUDIT_COMP

    CoreServices ..-> PKG_LOGGER
    CoreServices ..-> PKG_COMMON
    WorkerComponent ..-> PKG_LOGGER
    GatewayComponent ..-> PKG_LOGGER
"""

# 9. Figure 7.1: Multi-Database Entity Relationship (ER) Diagram
diagrams['fig7_1_database_erd.png'] = """graph LR
    subgraph AssetDatabase["asset_db"]
        ASSETS["Table: assets<br/>id (UUID, PK)<br/>hostname (VARCHAR)<br/>ip_address (INET)<br/>os_type (VARCHAR)<br/>criticality_tier (VARCHAR)<br/>vault_secret_uri (VARCHAR)"]
        ASSET_META["Table: asset_platform_metadata<br/>id (UUID, PK)<br/>asset_id (UUID, FK)<br/>ad_domain (VARCHAR)<br/>kernel_version (VARCHAR)"]
        ASSETS -->|1:N| ASSET_META
    end

    subgraph PolicyDatabase["policy_db"]
        POLICIES["Table: policies<br/>id (UUID, PK)<br/>code (VARCHAR, UK)<br/>name (VARCHAR)<br/>benchmark_family (VARCHAR)<br/>version (VARCHAR)<br/>is_active (BOOLEAN)"]
        CONTROLS["Table: controls<br/>id (UUID, PK)<br/>policy_id (UUID, FK)<br/>control_number (VARCHAR)<br/>severity (VARCHAR)<br/>check_assertion (JSONB)"]
        WAIVERS["Table: policy_waivers<br/>id (UUID, PK)<br/>policy_id (UUID, FK)<br/>asset_id (UUID)<br/>status (VARCHAR)<br/>expires_at (TIMESTAMP)"]
        POLICIES -->|1:N| CONTROLS
        POLICIES -->|1:N| WAIVERS
    end

    subgraph AssessmentDatabase["assessment_db"]
        ASSESSMENT_JOBS["Table: assessment_jobs<br/>id (UUID, PK)<br/>asset_id (UUID)<br/>policy_id (UUID)<br/>status (VARCHAR)<br/>scheduled_at (TIMESTAMP)<br/>completed_at (TIMESTAMP)"]
    end

    subgraph FindingDatabase["finding_db"]
        FINDINGS["Table: findings<br/>id (UUID, PK)<br/>assessment_job_id (UUID)<br/>asset_id (UUID)<br/>control_id (UUID)<br/>status (VARCHAR)<br/>calculated_risk (FLOAT8)<br/>actual_evidence (JSONB)"]
        SUPPRESSIONS["Table: suppressions<br/>id (UUID, PK)<br/>control_id (UUID)<br/>pattern (VARCHAR)<br/>reason (TEXT)"]
    end

    subgraph RemediationDatabase["remediation_db"]
        REMED_PLANS["Table: remediation_plans<br/>id (UUID, PK)<br/>finding_id (UUID)<br/>strategy (VARCHAR)<br/>approval_state (VARCHAR)<br/>preflight_sha256 (VARCHAR)"]
        REMED_APPROVALS["Table: remediation_approvals<br/>id (UUID, PK)<br/>plan_id (UUID, FK)<br/>custodian_id (VARCHAR)<br/>signature (VARCHAR)"]
        REMED_PLANS -->|1:N| REMED_APPROVALS
    end

    subgraph AuditDatabase["audit_db"]
        AUDIT_LEDGER["Table: audit_ledger<br/>id (UUID, PK)<br/>sequence_number (BIGSERIAL)<br/>event_type (VARCHAR)<br/>actor_id (VARCHAR)<br/>payload (JSONB)<br/>prev_hash (VARCHAR)<br/>current_hash (VARCHAR)<br/>rfc3161_token (TEXT)"]
    end

    ASSESSMENT_JOBS -.->|Produces| FINDINGS
    FINDINGS -.->|Remediated by| REMED_PLANS
    FINDINGS -.->|Attested in| AUDIT_LEDGER
    REMED_PLANS -.->|Attested in| AUDIT_LEDGER
"""

# 10. Figure 13.1: Production Kubernetes Deployment Diagram
diagrams['fig13_1_deployment_diagram.png'] = """graph TB
    subgraph EnterpriseNetwork["Corporate Network & Internet Access"]
        OPERATOR["SecOps Engineers & Auditors<br/>Workstations"]
        DNS_ROUTING["AWS Route 53 / Cloudflare DNS<br/>TLS 1.3 Termination"]
    end

    subgraph K8sCluster["Production Kubernetes Cluster (EKS / GKE)"]
        subgraph IngressNamespace["Namespace: ingress-nginx"]
            INGRESS["NGINX Ingress Controller<br/>Cert-Manager SSL / Let's Encrypt"]
        end

        subgraph ControlPlaneNamespace["Namespace: aegis-control-plane"]
            GW_POD["aegis-api-gateway (2 Replicas)<br/>HPA: CPU Over 70% | Non-root 10001"]
            ASSET_POD["asset-service (2 Replicas)"]
            POLICY_POD["policy-service (2 Replicas)"]
            ASSESS_POD["assessment-service (2 Replicas)"]
            ORCH_POD["job-orchestrator (2 Replicas)"]
            FINDING_POD["finding-service (3 Replicas)"]
            REMED_POD["remediation-service (2 Replicas)"]
            AUDIT_POD["audit-service (2 Replicas)"]
        end

        subgraph WorkerNamespace["Namespace: aegis-workers"]
            COLLECTOR_POD["aegis-collector (Clustered Mesh)<br/>Zone-Aware Deployment | Non-root 10001"]
        end

        subgraph InfraNamespace["Namespace: aegis-infra"]
            RABBIT_STATEFUL["RabbitMQ Cluster<br/>3 Nodes HA, Mirrored Queues"]
            REDIS_SENTINEL["Redis Sentinel Cluster<br/>3 Nodes Primary-Replica"]
            VAULT_CLUSTER["HashiCorp Vault HA<br/>Integrated Raft Storage"]
        end
    end

    subgraph ManagedDatabaseTier["Managed Cloud Database Tier (AWS RDS Multi-AZ)"]
        RDS_PG[("PostgreSQL 16 Multi-AZ Instance<br/>Databases: asset_db, policy_db, assessment_db,<br/>finding_db, remediation_db, audit_db<br/>AES-256 Storage Encryption")]
    end

    subgraph TargetFleet["Managed Target Fleet Infrastructure"]
        ZONE_PROD["Production Zone (VPC Peering)<br/>Linux / Windows EC2 Targets"]
        ZONE_ONPREM["On-Premises Datacenter (IPSec VPN)<br/>Bare-Metal Servers & Hypervisors"]
    end

    OPERATOR -->|"HTTPS :443"| DNS_ROUTING
    DNS_ROUTING --> INGRESS
    INGRESS --> GW_POD

    GW_POD --> ASSET_POD
    GW_POD --> POLICY_POD
    GW_POD --> ASSESS_POD
    GW_POD --> FINDING_POD
    GW_POD --> REMED_POD
    GW_POD --> AUDIT_POD

    GW_POD --> VAULT_CLUSTER
    ASSET_POD --> RDS_PG
    POLICY_POD --> RDS_PG
    ASSESS_POD --> RDS_PG
    FINDING_POD --> RDS_PG
    REMED_POD --> RDS_PG
    AUDIT_POD --> RDS_PG

    ASSESS_POD --> RABBIT_STATEFUL
    ORCH_POD --> REDIS_SENTINEL
    ORCH_POD --> RABBIT_STATEFUL
    RABBIT_STATEFUL --> COLLECTOR_POD

    COLLECTOR_POD -.->|"Ephemeral Creds"| VAULT_CLUSTER
    COLLECTOR_POD -->|"Outbound SSH / WinRM"| ZONE_PROD
    COLLECTOR_POD -->|"Outbound SSH / WinRM"| ZONE_ONPREM
"""

print(f"Total diagrams to render: {len(diagrams)}")
for filename, code in diagrams.items():
    out_path = os.path.join(DIAGRAMS_DIR, filename)
    render_and_crop(code, out_path, target_width=3200, window_w=5000, window_h=4000)

print("All diagram rendering completed successfully.")
