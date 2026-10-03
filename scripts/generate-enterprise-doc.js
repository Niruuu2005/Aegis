/**
 * AEGIS SCM — Enterprise Master Technical Documentation HTML & PDF Generator
 * 
 * Compiles docs/AEGIS_SCM_Enterprise_Technical_Documentation.md into an
 * industry-standard, publication-grade PDF deliverable with:
 * - 10 High-Resolution Embedded Diagrams (Base64 raster cards)
 * - Executive Cover Page with Corporate Metadata Grid & Badges
 * - Structured Table of Contents
 * - High-Contrast Terminal & Security Violation Cards
 * - Corporate Navy Tables with Alternating Rows and PASS/FAIL Badges
 * - Running Headers & Footers with Dynamic Page Numbers
 */

const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(REPO_ROOT, 'docs');
const DIAGRAMS_DIR = path.join(DOCS_DIR, 'diagrams');
const MD_FILE = path.join(DOCS_DIR, 'AEGIS_SCM_Enterprise_Technical_Documentation.md');
const HTML_FILE = path.join(DOCS_DIR, 'AEGIS_SCM_Enterprise_Technical_Documentation.html');
const PDF_FILE = path.join(DOCS_DIR, 'AEGIS_SCM_Enterprise_Technical_Documentation.pdf');
const DOWNLOADS_PDF = 'C:\\Users\\npati\\Downloads\\AEGIS_SCM_Enterprise_Technical_Documentation.pdf';
const VENDOR_DIR = path.join(__dirname, 'vendor');

console.log('========================================================================');
console.log('AEGIS SCM Master Enterprise Technical Documentation — Generator');
console.log('========================================================================');

if (!fs.existsSync(MD_FILE)) {
  console.error(`Source markdown file not found: ${MD_FILE}`);
  process.exit(1);
}

let markdown = fs.readFileSync(MD_FILE, 'utf-8');
console.log(`Loaded source markdown: ${MD_FILE} (${markdown.length} characters)`);

// Load all 10 diagram images as Base64 data URLs
const diagrams = [
  { id: 'fig4_1', tag: 'FIGURE 4.1', title: 'High-Level System Architecture and Operational Boundary', file: 'fig4_1_system_overview.png', caption: 'End-to-end multi-tier architecture illustrating client consumers, API Gateway (:8081), decoupled domain microservices (:3001-:3008), RabbitMQ broker (:5672), HashiCorp Vault (:8200), dedicated PostgreSQL databases, and isolated outbound execution plane collectors.' },
  { id: 'fig5_1', tag: 'FIGURE 5.1', title: 'Layered Microservices Architecture and Communication Topology', file: 'fig5_1_layered_microservices.png', caption: 'Detailed 7-tier architectural decomposition showing Presentation, Gateway, Business Logic, Async Messaging, Zero-Trust Identity, Database-per-Service Persistence, and Execution Plane layers.' },
  { id: 'fig6_1', tag: 'FIGURE 6.1', title: 'Enterprise SCM UML Use Case Diagram', file: 'fig6_1_use_case_diagram.png', caption: 'Formal UML Use Case Model illustrating interactions between SecOps Engineers, Compliance Auditors, Platform Administrators, CI/CD Pipelines, and Target Infrastructure across core platform capabilities.' },
  { id: 'fig6_2', tag: 'FIGURE 6.2', title: 'Core Domain UML Class Model and Entity Associations', file: 'fig6_2_domain_class_diagram.png', caption: 'Domain object class diagram specifying attributes, methods, visibility, and associations for Asset, Policy, Control, AssessmentJob, Finding, RemediationPlan, and AuditLedgerEntry.' },
  { id: 'fig6_3', tag: 'FIGURE 6.3', title: 'End-to-End Assessment Execution and Remediation Sequence Diagram', file: 'fig6_3_assessment_sequence.png', caption: 'Chronological UML sequence diagram tracing asynchronous scan dispatch, queue leasing, ephemeral Vault checkout, outbound SSH2 target execution, SHA-256 evidence hashing, drift evaluation, and cryptographic audit commit.' },
  { id: 'fig6_4', tag: 'FIGURE 6.4', title: 'Operator Interactive Shell and JIT Elevation UML Activity Diagram', file: 'fig6_4_activity_lifecycle.png', caption: 'Finite state machine modeling fleet discovery, posture snapshot, Vault handshake, SCM Workbench command loop, 4 Denied Rights interception, and Phase 1c JIT root privilege elevation and demotion.' },
  { id: 'fig6_5', tag: 'FIGURE 6.5', title: 'Data Flow Diagram (DFD Level 0 Context and Level 1 Microservices Flow)', file: 'fig6_5_data_flow_diagram.png', caption: 'Structured DFD Level 1 illustrating data flows between external entities (SecOps, Targets, Vault, SIEM), seven primary processing functions, and six isolated data stores (D1-D6).' },
  { id: 'fig6_6', tag: 'FIGURE 6.6', title: 'System Software Component Model and Microservice Interface Contracts', file: 'fig6_6_component_diagram.png', caption: 'Component diagram detailing software package boundaries, monorepo shared packages (@aegis/logger, @aegis/common), REST/JSON endpoints, and AMQP messaging interfaces.' },
  { id: 'fig7_1', tag: 'FIGURE 7.1', title: 'Multi-Database PostgreSQL Entity Relationship (ER) Schema Model', file: 'fig7_1_database_erd.png', caption: 'Normalized relational schema partitioned across isolated microservice databases (asset_db, policy_db, assessment_db, finding_db, remediation_db, audit_db) with primary/foreign keys and cryptographic Merkle hash chaining.' },
  { id: 'fig13_1', tag: 'FIGURE 13.1', title: 'Production Hardened Kubernetes Deployment and Infrastructure Topology', file: 'fig13_1_deployment_diagram.png', caption: 'Cloud-native production deployment topology in Kubernetes (AWS EKS / GKE) detailing Ingress-NGINX, control plane pods, collector mesh, HA RabbitMQ/Redis/Vault clusters, and Multi-AZ RDS.' }
];

const diagramBase64Map = {};
for (const d of diagrams) {
  const filePath = path.join(DIAGRAMS_DIR, d.file);
  if (fs.existsSync(filePath)) {
    diagramBase64Map[d.id] = fs.readFileSync(filePath).toString('base64');
    console.log(` - Loaded ${d.tag} (${d.file}): OK (${(diagramBase64Map[d.id].length / 1024).toFixed(1)} KB base64)`);
  } else {
    diagramBase64Map[d.id] = '';
    console.warn(` - MISSING diagram asset: ${filePath}`);
  }
}

// Diagram HTML Card Helper
function makeDiagramCard(tag, title, base64, mimeType, caption) {
  return `
<div class="arch-img-card">
  <div class="arch-img-header">
    <span class="fig-tag">${tag}</span>
    <span class="fig-title">${title}</span>
  </div>
  <div class="arch-img-wrapper">
    <img src="data:${mimeType};base64,${base64}" class="arch-img" alt="${title}" />
  </div>
  <div class="fig-caption">
    <strong>${tag}:</strong> ${caption}
  </div>
</div>
`;
}

// Replace Markdown image tags with publication-grade HTML cards
markdown = markdown.replace(/!\[Figure 4\.1:[^\]]*\]\(diagrams\/fig4_1_system_overview\.png\)\s*(\*Figure 4\.1:[^*]*\*)?/g, 
  makeDiagramCard(diagrams[0].tag, diagrams[0].title, diagramBase64Map['fig4_1'], 'image/png', diagrams[0].caption));

markdown = markdown.replace(/!\[Figure 5\.1:[^\]]*\]\(diagrams\/fig5_1_layered_microservices\.png\)\s*(\*Figure 5\.1:[^*]*\*)?/g, 
  makeDiagramCard(diagrams[1].tag, diagrams[1].title, diagramBase64Map['fig5_1'], 'image/png', diagrams[1].caption));

markdown = markdown.replace(/!\[Figure 6\.1:[^\]]*\]\(diagrams\/fig6_1_use_case_diagram\.png\)\s*(\*Figure 6\.1:[^*]*\*)?/g, 
  makeDiagramCard(diagrams[2].tag, diagrams[2].title, diagramBase64Map['fig6_1'], 'image/png', diagrams[2].caption));

markdown = markdown.replace(/!\[Figure 6\.2:[^\]]*\]\(diagrams\/fig6_2_domain_class_diagram\.png\)\s*(\*Figure 6\.2:[^*]*\*)?/g, 
  makeDiagramCard(diagrams[3].tag, diagrams[3].title, diagramBase64Map['fig6_2'], 'image/png', diagrams[3].caption));

markdown = markdown.replace(/!\[Figure 6\.3:[^\]]*\]\(diagrams\/fig6_3_assessment_sequence\.png\)\s*(\*Figure 6\.3:[^*]*\*)?/g, 
  makeDiagramCard(diagrams[4].tag, diagrams[4].title, diagramBase64Map['fig6_3'], 'image/png', diagrams[4].caption));

markdown = markdown.replace(/!\[Figure 6\.4:[^\]]*\]\(diagrams\/fig6_4_activity_lifecycle\.png\)\s*(\*Figure 6\.4:[^*]*\*)?/g, 
  makeDiagramCard(diagrams[5].tag, diagrams[5].title, diagramBase64Map['fig6_4'], 'image/png', diagrams[5].caption));

markdown = markdown.replace(/!\[Figure 6\.5:[^\]]*\]\(diagrams\/fig6_5_data_flow_diagram\.png\)\s*(\*Figure 6\.5:[^*]*\*)?/g, 
  makeDiagramCard(diagrams[6].tag, diagrams[6].title, diagramBase64Map['fig6_5'], 'image/png', diagrams[6].caption));

markdown = markdown.replace(/!\[Figure 6\.6:[^\]]*\]\(diagrams\/fig6_6_component_diagram\.png\)\s*(\*Figure 6\.6:[^*]*\*)?/g, 
  makeDiagramCard(diagrams[7].tag, diagrams[7].title, diagramBase64Map['fig6_6'], 'image/png', diagrams[7].caption));

markdown = markdown.replace(/!\[Figure 7\.1:[^\]]*\]\(diagrams\/fig7_1_database_erd\.png\)\s*(\*Figure 7\.1:[^*]*\*)?/g, 
  makeDiagramCard(diagrams[8].tag, diagrams[8].title, diagramBase64Map['fig7_1'], 'image/png', diagrams[8].caption));

markdown = markdown.replace(/!\[Figure 13\.1:[^\]]*\]\(diagrams\/fig13_1_deployment_diagram\.png\)\s*(\*Figure 13\.1:[^*]*\*)?/g, 
  makeDiagramCard(diagrams[9].tag, diagrams[9].title, diagramBase64Map['fig13_1'], 'image/png', diagrams[9].caption));

// Read vendor marked.js
const markedJs = fs.readFileSync(path.join(VENDOR_DIR, 'marked.min.js'), 'utf-8');
const escapedMarkdown = JSON.stringify(markdown);

// Master HTML Publication Template
const htmlTemplate = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>AEGIS SCM — Enterprise Technical Architecture & Master Engineering Documentation</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600;700&display=swap');

  @page {
    size: A4 portrait;
    margin: 18mm 15mm 18mm 15mm;
    @top-left {
      content: "AEGIS SCM — Enterprise Technical Architecture";
      font-family: 'Inter', sans-serif;
      font-size: 7.5pt;
      font-weight: 600;
      color: #64748b;
      letter-spacing: 0.3px;
    }
    @top-right {
      content: "CONFIDENTIAL · ENTERPRISE DELIVERABLE";
      font-family: 'Inter', sans-serif;
      font-size: 7.5pt;
      font-weight: 700;
      color: #0284c7;
      letter-spacing: 0.8px;
    }
    @bottom-left {
      content: "Microservices Specification · System Design · Security Architecture · Verification";
      font-family: 'Inter', sans-serif;
      font-size: 7.5pt;
      color: #64748b;
    }
    @bottom-right {
      content: "Page " counter(page);
      font-family: 'Inter', sans-serif;
      font-size: 7.5pt;
      font-weight: 700;
      color: #0f172a;
    }
  }

  @page:first {
    @top-left { content: none; }
    @top-right { content: none; }
    @bottom-left { content: none; }
    @bottom-right { content: none; }
  }

  * { box-sizing: border-box; }

  body {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    color: #1e293b;
    background: #ffffff;
    line-height: 1.6;
    font-size: 9.2pt;
    margin: 0;
    padding: 0;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  /* Cover Page */
  .cover-page {
    page-break-after: always;
    break-after: page;
    min-height: 252mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 24mm 16mm 18mm 16mm;
    background: linear-gradient(175deg, #ffffff 0%, #f8fafc 60%, #f0f9ff 100%);
    border: 1.5px solid #e2e8f0;
    border-radius: 12px;
  }

  .cover-top {
    border-bottom: 3px solid #0284c7;
    padding-bottom: 22px;
  }

  .cover-tag-row {
    display: flex;
    gap: 8px;
    margin-bottom: 14px;
    align-items: center;
  }

  .cover-badge-primary {
    background: #0f172a;
    color: #38bdf8;
    font-size: 7.5pt;
    font-weight: 800;
    letter-spacing: 1.2px;
    text-transform: uppercase;
    padding: 4px 10px;
    border-radius: 4px;
  }

  .cover-badge-secondary {
    background: #e0f2fe;
    color: #0369a1;
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 0.8px;
    text-transform: uppercase;
    padding: 4px 10px;
    border-radius: 4px;
    border: 1px solid #bae6fd;
  }

  .cover-badge-accent {
    background: #dcfce7;
    color: #15803d;
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 0.8px;
    text-transform: uppercase;
    padding: 4px 10px;
    border-radius: 4px;
    border: 1px solid #bbf7d0;
  }

  .cover-title {
    font-size: 26pt;
    font-weight: 900;
    color: #0f172a;
    line-height: 1.15;
    letter-spacing: -0.5px;
    margin: 0 0 10px 0;
  }

  .cover-subtitle {
    font-size: 13pt;
    font-weight: 600;
    color: #0284c7;
    margin: 0 0 14px 0;
    line-height: 1.35;
  }

  .cover-desc {
    font-size: 9.5pt;
    color: #475569;
    line-height: 1.55;
    margin: 0;
  }

  .cover-meta-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
    margin: 20px 0;
  }

  .cover-meta-card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-left: 3.5px solid #0284c7;
    padding: 10px 14px;
    border-radius: 6px;
  }

  .cover-meta-label {
    font-size: 7pt;
    font-weight: 700;
    text-transform: uppercase;
    color: #64748b;
    letter-spacing: 0.6px;
    margin-bottom: 2px;
  }

  .cover-meta-value {
    font-size: 8.5pt;
    font-weight: 600;
    color: #0f172a;
  }

  .cover-bottom {
    border-top: 1px solid #e2e8f0;
    padding-top: 16px;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
  }

  .cover-footer-text {
    font-size: 7.5pt;
    color: #64748b;
    line-height: 1.4;
  }

  .cover-footer-meta {
    text-align: right;
    font-size: 7.5pt;
    color: #475569;
  }

  /* Headings & Typography */
  h1 {
    font-size: 18pt;
    font-weight: 900;
    color: #0f172a;
    border-bottom: 2.5px solid #0284c7;
    padding-bottom: 6px;
    margin: 32px 0 16px 0;
    page-break-before: always;
    break-before: page;
    letter-spacing: -0.3px;
  }

  .content-container > h1:first-of-type {
    page-break-before: avoid;
    break-before: avoid;
  }

  h2 {
    font-size: 13pt;
    font-weight: 800;
    color: #0f172a;
    border-bottom: 1.5px solid #e2e8f0;
    padding-bottom: 4px;
    margin: 24px 0 12px 0;
    page-break-after: avoid;
    break-after: avoid;
  }

  h3 {
    font-size: 10.5pt;
    font-weight: 700;
    color: #0369a1;
    margin: 18px 0 8px 0;
    page-break-after: avoid;
    break-after: avoid;
  }

  h4 {
    font-size: 9.5pt;
    font-weight: 700;
    color: #334155;
    margin: 14px 0 6px 0;
    page-break-after: avoid;
  }

  p {
    margin: 0 0 10px 0;
    text-align: justify;
  }

  ul, ol {
    margin: 0 0 12px 0;
    padding-left: 22px;
  }

  li {
    margin-bottom: 4px;
  }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 14px 0 18px 0;
    font-size: 8pt;
    page-break-inside: avoid;
    break-inside: avoid;
    border: 1px solid #cbd5e1;
    box-shadow: 0 1px 3px rgba(0,0,0,0.04);
  }

  th {
    background: #0f172a;
    color: #f8fafc;
    font-weight: 700;
    text-align: left;
    padding: 8px 10px;
    border: 1px solid #1e293b;
    font-size: 7.5pt;
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }

  td {
    padding: 7px 10px;
    border: 1px solid #e2e8f0;
    vertical-align: top;
    line-height: 1.45;
  }

  tr:nth-child(even) td {
    background: #f8fafc;
  }

  /* Status Badges */
  code {
    font-family: 'JetBrains Mono', monospace;
    font-size: 8pt;
    background: #f1f5f9;
    color: #0f172a;
    padding: 2px 5px;
    border-radius: 4px;
    border: 1px solid #e2e8f0;
  }

  pre {
    background: #0f172a;
    color: #e2e8f0;
    padding: 12px 14px;
    border-radius: 6px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 7.8pt;
    line-height: 1.45;
    overflow-x: auto;
    margin: 12px 0 16px 0;
    border: 1px solid #334155;
    page-break-inside: avoid;
  }

  pre code {
    background: transparent;
    color: inherit;
    padding: 0;
    border: none;
    font-size: inherit;
  }

  /* Publication Diagram Card */
  .arch-img-card {
    margin: 20px 0 24px 0;
    border: 1.5px solid #cbd5e1;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 4px 10px rgba(15, 23, 42, 0.06);
    overflow: hidden;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .arch-img-header {
    background: linear-gradient(90deg, #0f172a 0%, #1e293b 100%);
    color: #ffffff;
    padding: 9px 14px;
    display: flex;
    align-items: center;
    gap: 10px;
    border-bottom: 2px solid #0284c7;
  }

  .fig-tag {
    background: #0284c7;
    color: #ffffff;
    font-size: 7pt;
    font-weight: 800;
    padding: 2px 7px;
    border-radius: 3px;
    letter-spacing: 0.8px;
    text-transform: uppercase;
  }

  .fig-title {
    font-size: 8.5pt;
    font-weight: 700;
    letter-spacing: 0.2px;
  }

  .arch-img-wrapper {
    padding: 12px;
    background: #ffffff;
    display: flex;
    justify-content: center;
    align-items: center;
  }

  .arch-img {
    max-width: 100%;
    height: auto;
    display: block;
    border-radius: 4px;
  }

  .fig-caption {
    background: #f8fafc;
    border-top: 1px solid #e2e8f0;
    padding: 8px 14px;
    font-size: 7.5pt;
    color: #475569;
    line-height: 1.45;
  }

  /* Callouts & Quotes */
  blockquote {
    margin: 14px 0 16px 0;
    padding: 10px 14px;
    background: #f0f9ff;
    border-left: 4px solid #0284c7;
    border-radius: 0 6px 6px 0;
    color: #0369a1;
    font-size: 8.5pt;
    line-height: 1.5;
    page-break-inside: avoid;
  }

  blockquote strong {
    color: #0c4a6e;
  }

  hr {
    border: none;
    border-top: 1px solid #e2e8f0;
    margin: 24px 0;
  }
</style>
</head>
<body>

<!-- Executive Cover Page -->
<div class="cover-page">
  <div class="cover-top">
    <div class="cover-tag-row">
      <span class="cover-badge-primary">ENTERPRISE SPECIFICATION</span>
      <span class="cover-badge-secondary">RELEASE 2.0</span>
      <span class="cover-badge-accent">100% QUALIFIED (159/159)</span>
    </div>
    <div class="cover-title">AEGIS SCM</div>
    <div class="cover-subtitle">Enterprise Security Configuration Management & Continuous Compliance Platform</div>
    <div class="cover-desc">
      Comprehensive Engineering Architecture, Microservices Decomposition, Multi-Standard Regulatory Governance, Attack Path Blast Radius Analysis, Closed-Loop Remediation, and Cryptographic Merkle Ledger Attestation.
    </div>
  </div>

  <div class="cover-meta-grid">
    <div class="cover-meta-card">
      <div class="cover-meta-label">Domain & Industry</div>
      <div class="cover-meta-value">Cybersecurity · Continuous Compliance · Drift Governance</div>
    </div>
    <div class="cover-meta-card">
      <div class="cover-meta-label">Authoring Organization</div>
      <div class="cover-meta-value">Aegis Open Source Engineering · Enterprise SecOps Group</div>
    </div>
    <div class="cover-meta-card">
      <div class="cover-meta-label">Core Architecture</div>
      <div class="cover-meta-value">Database-per-Service Microservices · Decoupled Collector Mesh</div>
    </div>
    <div class="cover-meta-card">
      <div class="cover-meta-label">Secrets & Zero Trust</div>
      <div class="cover-meta-value">HashiCorp Vault Dynamic Ephemeral Leases · RAM Zeroing</div>
    </div>
    <div class="cover-meta-card">
      <div class="cover-meta-label">Compliance Baselines</div>
      <div class="cover-meta-value">CIS v8 · NIST SP 800-53 R5 · DISA STIG · PCI-DSS 4.0 · ISO 27001</div>
    </div>
    <div class="cover-meta-card">
      <div class="cover-meta-label">Monorepo Test Pass Rate</div>
      <div class="cover-meta-value">100% (56 Test Suites · 239+ Monorepo Tests · 131 CLI Tests)</div>
    </div>
  </div>

  <div class="cover-bottom">
    <div class="cover-footer-text">
      <strong>Confidentiality Notice:</strong> Authoritative technical documentation for enterprise architecture review, compliance audit evaluation, and engineering deployment.
    </div>
    <div class="cover-footer-meta">
      <strong>Monorepo:</strong> <code>Niruuu2005/Aegis</code><br/>
      <strong>Date:</strong> October 2026 · v2.0
    </div>
  </div>
</div>

<!-- Main Markdown Document Content -->
<div class="content-container" id="content"></div>

<script>${markedJs}</script>
<script>
  const markdownSource = ${escapedMarkdown};
  marked.setOptions({
    gfm: true,
    breaks: false,
    headerIds: true,
    mangle: false
  });
  document.getElementById('content').innerHTML = marked.parse(markdownSource);

  // Enhance status badges in tables
  const tds = document.querySelectorAll('td');
  tds.forEach(td => {
    const text = td.textContent.trim();
    if (text === 'PASS' || text === 'Qualified' || text === 'Active' || text === '100.0%') {
      td.innerHTML = '<span style="background: #dcfce7; color: #15803d; font-weight: 700; padding: 2px 7px; border-radius: 3px; font-size: 7.5pt;">' + text + '</span>';
    } else if (text === 'FAIL' || text === 'ERROR') {
      td.innerHTML = '<span style="background: #fee2e2; color: #b91c1c; font-weight: 700; padding: 2px 7px; border-radius: 3px; font-size: 7.5pt;">' + text + '</span>';
    } else if (text === 'CRITICAL' || text === 'P0') {
      td.innerHTML = '<span style="background: #fef2f2; color: #991b1b; font-weight: 800; padding: 2px 6px; border-radius: 3px; font-size: 7.5pt; border: 1px solid #fecaca;">' + text + '</span>';
    } else if (text === 'HIGH' || text === 'P1') {
      td.innerHTML = '<span style="background: #fff7ed; color: #c2410c; font-weight: 700; padding: 2px 6px; border-radius: 3px; font-size: 7.5pt; border: 1px solid #fed7aa;">' + text + '</span>';
    }
  });
</script>
</body>
</html>
`;

fs.writeFileSync(HTML_FILE, htmlTemplate, 'utf-8');
console.log(`HTML generated: ${HTML_FILE} (${(fs.statSync(HTML_FILE).size / 1024).toFixed(1)} KB)`);

// Find browser engine
const candidateBrowsers = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];

let browserExe = null;
for (const b of candidateBrowsers) {
  if (fs.existsSync(b)) {
    browserExe = b;
    break;
  }
}

if (!browserExe) {
  console.error('Neither Google Chrome nor Microsoft Edge was found on the system.');
  process.exit(1);
}

console.log('Using browser engine:', browserExe);
console.log('Compiling publication PDF via Headless Chrome with virtual time budget...');

const chromeCmd = `"${browserExe}" --headless=new --disable-gpu --run-all-compositor-stages-before-draw --virtual-time-budget=15000 --print-to-pdf="${PDF_FILE}" "${HTML_FILE}"`;

try {
  execSync(chromeCmd, { stdio: 'inherit', timeout: 120000 });

  if (fs.existsSync(PDF_FILE)) {
    const stats = fs.statSync(PDF_FILE);
    console.log(`========================================================================`);
    console.log(`PDF Generated Successfully: ${PDF_FILE}`);
    console.log(`File Size: ${(stats.size / 1024).toFixed(2)} KB (${stats.size} bytes)`);
    console.log(`========================================================================`);

    try {
      fs.copyFileSync(PDF_FILE, DOWNLOADS_PDF);
      console.log(`Deliverable copied to: ${DOWNLOADS_PDF}`);
    } catch (copyErr) {
      console.warn(`Could not copy to Downloads: ${copyErr.message}`);
    }
  } else {
    console.error('PDF file was not created.');
    process.exit(1);
  }
} catch (err) {
  console.error('Error generating PDF:', err.message);
  process.exit(1);
}
