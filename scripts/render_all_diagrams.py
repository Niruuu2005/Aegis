import subprocess
import os
import time
from PIL import Image, ImageChops

REPO_ROOT = r'd:\Aegis SCM'
DOCS_DIR = os.path.join(REPO_ROOT, 'docs')
DIAGRAMS_DIR = os.path.join(DOCS_DIR, 'diagrams')
VENDOR_MERMAID = os.path.join(REPO_ROOT, 'scripts', 'vendor', 'mermaid.min.js')
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'

with open(VENDOR_MERMAID, 'r', encoding='utf-8') as f:
    mermaid_js = f.read()

diagram_1 = """graph TB
    subgraph OperatorLayer["Operator Layer"]
        CLI["aegis-cli (bin/aegis.js)"]
        TERM["TerminalSession (src/ui/terminal.js)"]
        GUARD["RightsPolicy Engine (src/security/rightsPolicy.js)"]
        WORKBENCH["ScmWorkbench (src/workbench/scmWorkbench.js)"]
    end

    subgraph ControlPlane["Aegis Control Plane (Microservices via Gateway :8081)"]
        GW["API Gateway (:8081)"]
        ASSET_SVC["Asset Service (:3001)"]
        POLICY_SVC["Policy Service (:3002)"]
        ASSESS_SVC["Assessment Service (:3003)"]
        FINDING_SVC["Finding Service (:3006)"]
        AUDIT_SVC["Audit Service (:3007)"]
        BROKER["Message Broker (RabbitMQ)"]
    end

    subgraph DataStorage["Data and Secret Storage"]
        VAULT["HashiCorp Vault / Secret Engine (vault://)"]
        AUDIT_DB[("audit_db (SHA-256 Ledger)")]
    end

    subgraph TargetPlane["Target Execution Plane"]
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
    WORKBENCH -.->|"vault:// credentials"| VAULT"""

diagram_2 = """stateDiagram-v2
    [*] --> FleetDiscovery: Launch aegis-cli
    FleetDiscovery --> SystemConfig: Select Device
    SystemConfig --> ConnectionPrompt: Review Posture & Configuration
    ConnectionPrompt --> [*]: Reject [n]
    ConnectionPrompt --> VaultResolution: Confirm [Y]
    VaultResolution --> SessionInit: Ephemeral audit credentials loaded
    SessionInit --> SCMWorkbench: Secure transport established

    state SCMWorkbench {
        [*] --> CommandLoop
        CommandLoop --> SecurityGuardrail: Enter command
        SecurityGuardrail --> InterceptViolation: Denied mutation / unmanaged escalation
        InterceptViolation --> AuditLedger: SCM_ACCESS_DENIED_VIOLATION
        InterceptViolation --> CommandLoop: Block before transport
        SecurityGuardrail --> MicroservicesScan: scan / inspect
        SecurityGuardrail --> LiveShellExec: Allowed read-only command
        SecurityGuardrail --> ElevationGate: elevate
        ElevationGate --> CommandLoop: Missing justification / denied entitlement
        ElevationGate --> JitVaultResolution: Business justification + Policy approval
        JitVaultResolution --> RootInspection: Ephemeral JIT root secret
        RootInspection --> RootInspection: Deep read-only inspection
        RootInspection --> CommandLoop: drop / exit; zero JIT secret
        LiveShellExec --> CommandLoop
        MicroservicesScan --> CommandLoop
    }

    SCMWorkbench --> MemoryZeroing: Exit / Disconnect
    MemoryZeroing --> AuditCommit: SCM_OPERATOR_SESSION_TERMINATED
    AuditCommit --> [*]"""

def render_and_crop(mermaid_code, out_png, width=2800, height=1800, scale=2.5):
    html = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  body {{
    background: #ffffff;
    margin: 0;
    padding: 40px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    display: inline-block;
  }}
  .mermaid-wrapper {{
    transform: scale({scale});
    transform-origin: 0 0;
    display: inline-block;
  }}
  .mermaid {{
    display: inline-block;
    background: #ffffff;
  }}
</style>
<script>{mermaid_js}</script>
</head>
<body>
<div class="mermaid-wrapper">
  <div class="mermaid">
{mermaid_code}
  </div>
</div>
<script>
  mermaid.initialize({{
    startOnLoad: false,
    theme: 'neutral',
    securityLevel: 'loose',
    fontFamily: '-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif'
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
        '--virtual-time-budget=5000',
        f'--window-size={width},{height}',
        f'--screenshot={out_png}',
        abs_html
    ]
    subprocess.run(cmd, check=True)
    time.sleep(1.0)
    try:
        if os.path.exists(temp_html):
            os.remove(temp_html)
    except Exception:
        pass

    if os.path.exists(out_png):
        im = Image.open(out_png).convert('RGB')
        bg = Image.new('RGB', im.size, (255, 255, 255))
        diff = ImageChops.difference(im, bg)
        bbox = diff.getbbox()
        if bbox:
            pad = 20
            crop_box = (
                max(0, bbox[0] - pad),
                max(0, bbox[1] - pad),
                min(im.width, bbox[2] + pad),
                min(im.height, bbox[3] + pad)
            )
            cropped = im.crop(crop_box)
            cropped.save(out_png, 'PNG')
            print(f"Generated: {out_png} ({cropped.size[0]}x{cropped.size[1]}, {os.path.getsize(out_png)} bytes)")

png_1 = os.path.join(DIAGRAMS_DIR, 'aegis-control-plane-topology.png')
png_2 = os.path.join(DIAGRAMS_DIR, 'aegis-operational-lifecycle-statemachine.png')

render_and_crop(diagram_1, png_1, width=3200, height=1800, scale=2.2)
render_and_crop(diagram_2, png_2, width=3200, height=2800, scale=2.0)
