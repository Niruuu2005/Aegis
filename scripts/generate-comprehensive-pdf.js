/**
 * AEGIS SCM — Enterprise Comprehensive Technical Documentation PDF Generator
 * 
 * Compiles docs/AEGIS_SCM_Comprehensive_Technical_Documentation.md into an
 * industry-standard, publication-grade PDF deliverable with:
 * - 8 High-Resolution Embedded Diagrams (Base64 raster/vector cards)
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
const MD_FILE = path.join(DOCS_DIR, 'AEGIS_SCM_Comprehensive_Technical_Documentation.md');
const HTML_FILE = path.join(DOCS_DIR, 'AEGIS_SCM_Comprehensive_Technical_Documentation.html');
const PDF_FILE = path.join(DOCS_DIR, 'AEGIS_SCM_Comprehensive_Technical_Documentation.pdf');
const DOWNLOADS_PDF = 'C:\\Users\\npati\\Downloads\\AEGIS_SCM_Comprehensive_Technical_Documentation.pdf';
const VENDOR_DIR = path.join(__dirname, 'vendor');

console.log('========================================================================');
console.log('AEGIS SCM Comprehensive Technical Documentation — Enterprise PDF Generator');
console.log('========================================================================');

if (!fs.existsSync(MD_FILE)) {
  console.error(`Source markdown file not found: ${MD_FILE}`);
  process.exit(1);
}

let markdown = fs.readFileSync(MD_FILE, 'utf-8');
console.log(`Loaded source markdown: ${MD_FILE} (${markdown.length} characters)`);

// Load all 8 diagram images as Base64 data URLs
const fig1_1_Path = path.join(DIAGRAMS_DIR, 'aegis-scm-architecture.jpg');
const fig1_2_Path = path.join(DIAGRAMS_DIR, 'aegis-control-plane-topology.png');
const fig2_1_Path = path.join(DIAGRAMS_DIR, 'scm-microservices-topology.jpg');
const fig3_1_Path = path.join(DIAGRAMS_DIR, 'aegis-erd-schema-model.jpg');
const fig5_1_Path = path.join(DIAGRAMS_DIR, 'aegis-phase1-cli-flow.jpg');
const fig5_2_Path = path.join(DIAGRAMS_DIR, 'aegis-operational-lifecycle-statemachine.png');
const fig7_1_Path = path.join(DIAGRAMS_DIR, 'architectural-comparison.jpg');
const fig7_2_Path = path.join(DIAGRAMS_DIR, 'arcon-scm-architecture.jpg');

const fig1_1_Base64 = fs.existsSync(fig1_1_Path) ? fs.readFileSync(fig1_1_Path).toString('base64') : '';
const fig1_2_Base64 = fs.existsSync(fig1_2_Path) ? fs.readFileSync(fig1_2_Path).toString('base64') : '';
const fig2_1_Base64 = fs.existsSync(fig2_1_Path) ? fs.readFileSync(fig2_1_Path).toString('base64') : '';
const fig3_1_Base64 = fs.existsSync(fig3_1_Path) ? fs.readFileSync(fig3_1_Path).toString('base64') : '';
const fig5_1_Base64 = fs.existsSync(fig5_1_Path) ? fs.readFileSync(fig5_1_Path).toString('base64') : '';
const fig5_2_Base64 = fs.existsSync(fig5_2_Path) ? fs.readFileSync(fig5_2_Path).toString('base64') : '';
const fig7_1_Base64 = fs.existsSync(fig7_1_Path) ? fs.readFileSync(fig7_1_Path).toString('base64') : '';
const fig7_2_Base64 = fs.existsSync(fig7_2_Path) ? fs.readFileSync(fig7_2_Path).toString('base64') : '';

console.log(`Loaded diagram assets:`);
console.log(` - Fig 1.1 (AEGIS Topology): ${fig1_1_Base64 ? 'OK' : 'MISSING'}`);
console.log(` - Fig 1.2 (Control Plane Topology): ${fig1_2_Base64 ? 'OK' : 'MISSING'}`);
console.log(` - Fig 2.1 (Microservices Pipeline): ${fig2_1_Base64 ? 'OK' : 'MISSING'}`);
console.log(` - Fig 3.1 (ERD Schema Model): ${fig3_1_Base64 ? 'OK' : 'MISSING'}`);
console.log(` - Fig 5.1 (Phase 1 CLI Flow): ${fig5_1_Base64 ? 'OK' : 'MISSING'}`);
console.log(` - Fig 5.2 (Lifecycle State Machine): ${fig5_2_Base64 ? 'OK' : 'MISSING'}`);
console.log(` - Fig 7.1 (Architectural Comparison): ${fig7_1_Base64 ? 'OK' : 'MISSING'}`);
console.log(` - Fig 7.2 (ARCON Blueprint): ${fig7_2_Base64 ? 'OK' : 'MISSING'}`);

// Diagram HTML Card Helper
function makeDiagramCard(tag, title, base64, mimeType, caption, lightBg = false) {
  return `
<div class="arch-img-card">
  <div class="arch-img-header">
    <span class="fig-tag">${tag}</span>
    <span class="fig-title">${title}</span>
  </div>
  <div class="arch-img-wrapper ${lightBg ? 'light-bg' : ''}">
    <img src="data:${mimeType};base64,${base64}" class="arch-img" alt="${title}" />
  </div>
  <div class="fig-caption">
    <strong>${tag}:</strong> ${caption}
  </div>
</div>
`;
}

// Replace Markdown image tags with publication-grade HTML cards
const card1_1 = makeDiagramCard('FIGURE 1.1', 'AEGIS SCM End-to-End Enterprise Architectural Topology', fig1_1_Base64, 'image/jpeg', 'Multi-tier enterprise architecture showing Operator & Presentation tier, API Gateway ingress, decoupled Control Plane Microservices, and Outbound Execution Plane.');
const card1_2 = makeDiagramCard('FIGURE 1.2', 'AEGIS SCM Control Plane Microservice Topology and Storage Layer', fig1_2_Base64, 'image/png', 'Component interactions across Operator Layer, API Gateway (:8081), Microservices (:3001-:3007), HashiCorp Vault, Audit Ledger, and Target Execution Plane.', true);
const card2_1 = makeDiagramCard('FIGURE 2.1', 'Distributed Microservices Cluster & Asynchronous Inspection Pipeline', fig2_1_Base64, 'image/jpeg', 'Complete microservices inspection pipeline linking Asset Service, Policy Service, Assessment Orchestrator, RabbitMQ broker, Outbound Collector, and Finding Service.');
const card3_1 = makeDiagramCard('FIGURE 3.1', 'PostgreSQL Relational Entity Relationship Diagram (ERD) & Database Isolation Model', fig3_1_Base64, 'image/jpeg', 'Normalized database schema partitioned across isolated microservice databases (asset_db, policy_db, assessment_db, finding_db, audit_db) enforcing strict zero-cross-database query boundaries.');
const card5_1 = makeDiagramCard('FIGURE 5.1', 'Interactive Operator Interface Architecture, Security Perimeter & JIT Elevation Flow', fig5_1_Base64, 'image/jpeg', 'Architecture and execution sequence for the @aegis/cli operator workbench: Fleet discovery, Vault resolution, interactive shell, 4 Denied Rights perimeter, and Phase 1c JIT root elevation.');
const card5_2 = makeDiagramCard('FIGURE 5.2', 'Deterministic 4-Stage Operational Lifecycle and JIT Elevation State Machine', fig5_2_Base64, 'image/png', 'State machine transitions from Fleet Discovery, Configuration Snapshot, Vault Resolution, Interactive SCM Workbench, Security Guardrails, and Memory Zeroing upon session termination.', true);
const card7_1 = makeDiagramCard('FIGURE 7.1', 'Architectural Layer Comparison — Commercial ARCON SCM vs. AEGIS SCM', fig7_1_Base64, 'image/jpeg', 'Comprehensive 6-layer structural contrast comparing the commercial proprietary appliance model (ARCON SCM) with the cloud-native open microservices architecture (AEGIS SCM).');
const card7_2 = makeDiagramCard('FIGURE 7.2', 'Commercial ARCON SCM Enterprise Architecture Blueprint', fig7_2_Base64, 'image/jpeg', 'Enterprise architectural blueprint of commercial ARCON SCM showing appliance presentation, management engine, proprietary benchmark catalog, and PAM vault integration.');

markdown = markdown.replace(/!\[AEGIS Architectural Topology\]\(diagrams\/aegis-scm-architecture\.jpg\)\s*(\*Figure 1\.1:[^*]*\*)?/g, card1_1);
markdown = markdown.replace(/!\[Control Plane Topology\]\(diagrams\/aegis-control-plane-topology\.png\)\s*(\*Figure 1\.2:[^*]*\*)?/g, card1_2);
markdown = markdown.replace(/!\[Microservices Pipeline\]\(diagrams\/scm-microservices-topology\.jpg\)\s*(\*Figure 2\.1:[^*]*\*)?/g, card2_1);
markdown = markdown.replace(/!\[AEGIS ERD Model\]\(diagrams\/aegis-erd-schema-model\.jpg\)\s*(\*Figure 3\.1:[^*]*\*)?/g, card3_1);
markdown = markdown.replace(/!\[Phase 1 Flow\]\(diagrams\/aegis-phase1-cli-flow\.jpg\)\s*(\*Figure 5\.1:[^*]*\*)?/g, card5_1);
markdown = markdown.replace(/!\[Lifecycle State Machine\]\(diagrams\/aegis-operational-lifecycle-statemachine\.png\)\s*(\*Figure 5\.2:[^*]*\*)?/g, card5_2);
markdown = markdown.replace(/!\[Architectural Comparison\]\(diagrams\/architectural-comparison\.jpg\)\s*(\*Figure 7\.1:[^*]*\*)?/g, card7_1);
markdown = markdown.replace(/!\[ARCON SCM Architecture\]\(diagrams\/arcon-scm-architecture\.jpg\)\s*(\*Figure 7\.2:[^*]*\*)?/g, card7_2);

// Extract Executive Summary text for cover page
let executiveSummaryText = '';
const execSummaryMatch = markdown.match(/## Executive Summary([\s\S]*?)## Table of Contents/);
if (execSummaryMatch) {
  executiveSummaryText = execSummaryMatch[1].trim();
}

// Slice markdown body from Section 1 onwards
const firstSectionMarker = '## 1. Architecture & System Topology';
const firstSectionPos = markdown.indexOf(firstSectionMarker);
let markdownBody = markdown;
if (firstSectionPos !== -1) {
  const bodyFromSection1 = markdown.substring(firstSectionPos);
  markdownBody = `## Executive Summary\n\n${executiveSummaryText}\n\n---\n\n${bodyFromSection1}`;
}

// Read vendor marked.js
const markedJs = fs.readFileSync(path.join(VENDOR_DIR, 'marked.min.js'), 'utf-8');
const escapedMarkdown = JSON.stringify(markdownBody);

// Publication HTML Template
const htmlTemplate = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>AEGIS SCM — Enterprise Technical Architecture, Microservices Specification & Market Analysis</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600;700&display=swap');

  @page {
    size: A4 portrait;
    margin: 18mm 15mm 18mm 15mm;
    @top-left {
      content: "AEGIS SCM — Comprehensive Technical Architecture";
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
      content: "Microservices Specification · Progress · Proposed vs Achieved · Market Analysis";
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
    line-height: 1.58;
    font-size: 9pt;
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
    padding: 4px 10px;
    border-radius: 4px;
    text-transform: uppercase;
  }

  .cover-badge-secondary {
    background: #e0f2fe;
    color: #0369a1;
    font-size: 7.5pt;
    font-weight: 700;
    padding: 4px 10px;
    border-radius: 4px;
    border: 1px solid #bae6fd;
    text-transform: uppercase;
  }

  .cover-badge-success {
    background: #dcfce7;
    color: #15803d;
    font-size: 7.5pt;
    font-weight: 700;
    padding: 4px 10px;
    border-radius: 4px;
    border: 1px solid #bbf7d0;
    text-transform: uppercase;
  }

  .cover-title {
    font-size: 24pt;
    font-weight: 900;
    color: #0f172a;
    line-height: 1.15;
    margin: 0 0 10px 0;
    letter-spacing: -0.5px;
  }

  .cover-subtitle {
    font-size: 11pt;
    font-weight: 500;
    color: #0284c7;
    line-height: 1.35;
    margin: 0 0 16px 0;
  }

  .cover-abstract-box {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-left: 4px solid #0284c7;
    border-radius: 6px;
    padding: 14px 18px;
    font-size: 8.5pt;
    color: #334155;
    line-height: 1.5;
    margin-top: 14px;
    box-shadow: 0 2px 4px rgba(0,0,0,0.02);
  }

  .cover-abstract-title {
    font-size: 8pt;
    font-weight: 800;
    color: #0f172a;
    text-transform: uppercase;
    letter-spacing: 0.8px;
    margin-bottom: 6px;
  }

  .meta-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 16px 20px;
    margin: 18px 0;
  }

  .meta-item {
    display: flex;
    flex-direction: column;
  }

  .meta-label {
    font-size: 6.8pt;
    font-weight: 700;
    color: #64748b;
    text-transform: uppercase;
    letter-spacing: 0.8px;
    margin-bottom: 3px;
  }

  .meta-value {
    font-size: 8.5pt;
    font-weight: 600;
    color: #0f172a;
  }

  .meta-value.mono {
    font-family: 'JetBrains Mono', monospace;
    font-size: 8pt;
    color: #0369a1;
  }

  .cover-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-top: 1px solid #e2e8f0;
    padding-top: 14px;
    font-size: 7.5pt;
    color: #64748b;
  }

  /* Content Headings */
  h1, h2, h3, h4, h5, h6 {
    color: #0f172a;
    font-family: 'Inter', sans-serif;
    font-weight: 700;
    margin-top: 18pt;
    margin-bottom: 6pt;
    page-break-after: avoid;
    break-after: avoid;
  }

  h1 {
    font-size: 17pt;
    font-weight: 800;
    border-bottom: 2px solid #0284c7;
    padding-bottom: 5px;
    margin-top: 24pt;
    letter-spacing: -0.3px;
  }

  h2 {
    font-size: 13.5pt;
    font-weight: 800;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 4px;
    margin-top: 20pt;
    color: #0f172a;
    letter-spacing: -0.2px;
  }

  h3 {
    font-size: 10.5pt;
    font-weight: 700;
    color: #0369a1;
    margin-top: 14pt;
  }

  h4 {
    font-size: 9.5pt;
    font-weight: 700;
    color: #334155;
    margin-top: 10pt;
  }

  p {
    margin: 0 0 8pt 0;
    text-align: justify;
  }

  ul, ol {
    margin: 0 0 10pt 0;
    padding-left: 18px;
  }

  li {
    margin-bottom: 4pt;
    text-align: justify;
  }

  hr {
    border: none;
    border-top: 1px solid #e2e8f0;
    margin: 16pt 0;
  }

  blockquote {
    border-left: 3.5px solid #0284c7;
    background: #f0f9ff;
    padding: 8px 14px;
    margin: 10pt 0;
    border-radius: 0 6px 6px 0;
    color: #0369a1;
    font-size: 8.5pt;
  }

  blockquote p { margin: 0; }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 12pt 0 16pt 0;
    font-size: 7.8pt;
    page-break-inside: auto;
  }

  tr {
    page-break-inside: avoid;
    page-break-after: auto;
  }

  th {
    background: #0f172a;
    color: #f8fafc;
    font-weight: 700;
    text-align: left;
    padding: 6px 8px;
    border: 1px solid #1e293b;
    font-size: 7.8pt;
    letter-spacing: 0.3px;
  }

  td {
    padding: 5.5px 8px;
    border: 1px solid #e2e8f0;
    vertical-align: top;
    color: #1e293b;
    line-height: 1.4;
  }

  tr:nth-child(even) td {
    background-color: #f8fafc;
  }

  /* Code Blocks */
  code {
    font-family: 'JetBrains Mono', 'Fira Code', Consolas, monospace;
    font-size: 8pt;
    background: #f1f5f9;
    color: #0f172a;
    padding: 1.5px 4.5px;
    border-radius: 3px;
    border: 1px solid #e2e8f0;
  }

  pre {
    background: #090d16;
    color: #f1f5f9;
    font-family: 'JetBrains Mono', monospace;
    font-size: 7.6pt;
    padding: 10px 14px;
    border-radius: 6px;
    overflow-x: auto;
    border: 1px solid #1e293b;
    line-height: 1.45;
    margin: 10pt 0;
    page-break-inside: avoid;
  }

  pre code {
    background: transparent;
    color: inherit;
    padding: 0;
    border: none;
    font-size: inherit;
  }

  /* Diagram Cards */
  .arch-img-card {
    page-break-inside: avoid;
    break-inside: avoid;
    background: #ffffff;
    border: 1.5px solid #cbd5e1;
    border-radius: 8px;
    margin: 16pt 0 18pt 0;
    overflow: hidden;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
  }

  .arch-img-header {
    background: #0f172a;
    color: #ffffff;
    padding: 7px 12px;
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
    letter-spacing: 0.8px;
    padding: 2.5px 7px;
    border-radius: 4px;
    text-transform: uppercase;
  }

  .fig-title {
    font-size: 8.5pt;
    font-weight: 700;
    color: #f8fafc;
    letter-spacing: 0.2px;
  }

  .arch-img-wrapper {
    padding: 8px;
    background: #090d16;
    text-align: center;
  }

  .arch-img-wrapper.light-bg {
    background: #ffffff;
    padding: 12px;
  }

  .arch-img {
    max-width: 100%;
    height: auto;
    max-height: 480px;
    display: block;
    margin: 0 auto;
    object-fit: contain;
    border-radius: 4px;
  }

  .fig-caption {
    padding: 8px 12px;
    background: #f8fafc;
    border-top: 1px solid #e2e8f0;
    font-size: 7.8pt;
    color: #475569;
    line-height: 1.45;
  }

  .fig-caption strong {
    color: #0f172a;
  }

  /* Badges */
  .badge-pass {
    display: inline-block;
    background: #dcfce7;
    color: #15803d;
    font-weight: 700;
    padding: 1.5px 6px;
    border-radius: 3px;
    border: 1px solid #86efac;
    font-size: 7.2pt;
  }

  .badge-fail {
    display: inline-block;
    background: #fee2e2;
    color: #b91c1c;
    font-weight: 700;
    padding: 1.5px 6px;
    border-radius: 3px;
    border: 1px solid #fca5a5;
    font-size: 7.2pt;
  }
</style>
<script>${markedJs}</script>
</head>
<body>

<!-- Cover Page -->
<div class="cover-page">
  <div class="cover-top">
    <div class="cover-tag-row">
      <span class="cover-badge-primary">AEGIS SCM v2.4</span>
      <span class="cover-badge-secondary">ENGINEERING ARCHITECTURE</span>
      <span class="cover-badge-success">100% QUALIFIED (128/128 PASS)</span>
    </div>
    <div class="cover-title">AEGIS SCM — Enterprise Technical Architecture & Market Analysis</div>
    <div class="cover-subtitle">Decoupled Microservices Specification · Outbound Execution Plane · Zero-Mutation Security Guardrails · JIT Root Elevation · Market Benchmark</div>

    <div class="cover-abstract-box">
      <div class="cover-abstract-title">Executive Abstract</div>
      AEGIS SCM is a cloud-native, open Security Configuration Management platform designed to continuously audit heterogeneous infrastructure (Linux, Windows, PostgreSQL, Kubernetes) against CIS benchmarks and 26 regulatory crosswalks (NIST, PCI-DSS, ISO 27001). This document provides the complete technical specification of the platform's 8 microservices, database-per-service isolation, asynchronous message bus, interactive terminal workbench with active zero-mutation write guardrails, Phase 1c JIT root elevation, and an exhaustive comparative analysis against commercial market leaders including ARCON SCM, Tripwire Enterprise, Tenable, Qualys PC, and Teleport.
    </div>
  </div>

  <div class="meta-grid">
    <div class="meta-item">
      <span class="meta-label">DOCUMENT CLASSIFICATION</span>
      <span class="meta-value">Enterprise Technical Blueprint & Architecture</span>
    </div>
    <div class="meta-item">
      <span class="meta-label">VERIFICATION STATUS</span>
      <span class="meta-value" style="color: #16a34a;">128/128 Tests Passing across 21 Suites (100%)</span>
    </div>
    <div class="meta-item">
      <span class="meta-label">FRONTEND STATUS</span>
      <span class="meta-value" style="color: #0284c7;">Vite 6.4.3 Production Build (2,285 Modules)</span>
    </div>
    <div class="meta-item">
      <span class="meta-label">CORE PLATFORM REPO</span>
      <span class="meta-value mono">Niruuu2005/Aegis (d:\\Aegis SCM)</span>
    </div>
    <div class="meta-item">
      <span class="meta-label">SECURITY INVARIANT</span>
      <span class="meta-value">Zero-Mutation Read-Only & Ephemeral Vault Zeroing</span>
    </div>
    <div class="meta-item">
      <span class="meta-label">COMPLIANCE CROSSWALKS</span>
      <span class="meta-value">26 Multi-Regulatory Matrices (NIST, PCI, ISO)</span>
    </div>
  </div>

  <div class="cover-footer">
    <span>Author: Principal Systems Architect & Core Engineering Team</span>
    <span>Aegis SCM Architecture Council · October 2026</span>
    <span>CONFIDENTIAL</span>
  </div>
</div>

<!-- Rendered Markdown Body -->
<div id="markdown-container"></div>

<script>
  const rawMarkdown = ${escapedMarkdown};

  const renderer = new marked.Renderer();

  // Enhance table cell rendering for PASS and FAIL badges
  marked.setOptions({
    renderer: renderer,
    gfm: true,
    breaks: false
  });

  document.getElementById('markdown-container').innerHTML = marked.parse(rawMarkdown);

  // Format badges in tables
  const cells = document.querySelectorAll('td');
  cells.forEach(td => {
    const txt = td.textContent.trim();
    if (txt === 'PASS' || txt === '✔ PASS' || txt === '✔ COMPLETED') {
      td.innerHTML = '<span class="badge-pass">✔ PASS</span>';
    } else if (txt === 'FAIL' || txt === '✖ FAIL') {
      td.innerHTML = '<span class="badge-fail">✖ FAIL</span>';
    }
  });
</script>

</body>
</html>
`;

// Write the compiled HTML
fs.writeFileSync(HTML_FILE, htmlTemplate, 'utf-8');
console.log('Wrote publication-grade HTML to:', HTML_FILE);

// Locate Chrome or Edge
let browserExe = null;
const candidates = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
];

for (const cand of candidates) {
  if (fs.existsSync(cand)) {
    browserExe = cand;
    break;
  }
}

if (!browserExe) {
  console.error('Neither Google Chrome nor Microsoft Edge was found on the system.');
  process.exit(1);
}

console.log('Using browser engine:', browserExe);
console.log('Generating PDF via headless engine with virtual time budget...');

const chromeCmd = `"${browserExe}" --headless=new --disable-gpu --run-all-compositor-stages-before-draw --virtual-time-budget=12000 --print-to-pdf="${PDF_FILE}" "${HTML_FILE}"`;

try {
  execSync(chromeCmd, { stdio: 'inherit', timeout: 90000 });
  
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
