/**
 * AEGIS SCM — Publication-Grade Phase 1 Technical Documentation PDF Generator
 * 
 * Compiles docs/AEGIS_SCM_Phase1a_1b_1c_Technical_Documentation.md into an
 * industry-standard, publication-grade PDF deliverable.
 * 
 * Features:
 * - High-resolution embedded vector/raster architectural diagrams:
 *     * Figure 1.1: Interactive Operator Interface Architecture & JIT Elevation Flow (aegis-phase1-cli-flow.jpg)
 *     * Figure 1.2: Control Plane Microservice Topology (aegis-control-plane-topology.png)
 *     * Figure 2.1: 4-Stage Operational Lifecycle State Machine (aegis-operational-lifecycle-statemachine.png)
 *     * Figure 6.1: Distributed Microservices Cluster & Inspection Pipeline (scm-microservices-topology.jpg)
 * - Executive cover page with corporate metadata and verification attestation
 * - Formatted Table of Contents
 * - High-contrast terminal & SCM security violation cards
 * - Modern typography (Inter & JetBrains Mono)
 * - Automatic page numbering, running headers & footers
 * - Chrome/Edge headless rendering engine with virtual time budget
 */

const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(REPO_ROOT, 'docs');
const DIAGRAMS_DIR = path.join(DOCS_DIR, 'diagrams');
const MD_FILE = path.join(DOCS_DIR, 'AEGIS_SCM_Phase1a_1b_1c_Technical_Documentation.md');
const HTML_FILE = path.join(DOCS_DIR, 'AEGIS_SCM_Phase1a_1b_1c_Technical_Documentation.html');
const PDF_FILE = path.join(DOCS_DIR, 'AEGIS_SCM_Phase1a_1b_1c_Technical_Documentation.pdf');
const DOWNLOADS_PDF = 'C:\\Users\\npati\\Downloads\\AEGIS_SCM_Phase1a_1b_1c_Technical_Documentation.pdf';
const VENDOR_DIR = path.join(__dirname, 'vendor');

console.log('=============================================================');
console.log('AEGIS SCM Phase 1 Technical Report — Enterprise PDF Generator');
console.log('=============================================================');

if (!fs.existsSync(MD_FILE)) {
  console.error(`Source markdown file not found: ${MD_FILE}`);
  process.exit(1);
}

let markdown = fs.readFileSync(MD_FILE, 'utf-8');
console.log(`Loaded source markdown: ${MD_FILE} (${markdown.length} characters)`);

// Load all 4 diagram images as Base64 data URLs
const fig1_1_Path = path.join(DIAGRAMS_DIR, 'aegis-phase1-cli-flow.jpg');
const fig1_2_Path = path.join(DIAGRAMS_DIR, 'aegis-control-plane-topology.png');
const fig2_1_Path = path.join(DIAGRAMS_DIR, 'aegis-operational-lifecycle-statemachine.png');
const fig6_1_Path = path.join(DIAGRAMS_DIR, 'scm-microservices-topology.jpg');

const fig1_1_Base64 = fs.existsSync(fig1_1_Path) ? fs.readFileSync(fig1_1_Path).toString('base64') : '';
const fig1_2_Base64 = fs.existsSync(fig1_2_Path) ? fs.readFileSync(fig1_2_Path).toString('base64') : '';
const fig2_1_Base64 = fs.existsSync(fig2_1_Path) ? fs.readFileSync(fig2_1_Path).toString('base64') : '';
const fig6_1_Base64 = fs.existsSync(fig6_1_Path) ? fs.readFileSync(fig6_1_Path).toString('base64') : '';

console.log(`Diagram assets loaded:`);
console.log(` - Figure 1.1 (Phase 1 CLI Flow): ${fig1_1_Base64 ? 'OK (' + (fig1_1_Base64.length / 1024).toFixed(1) + ' KB Base64)' : 'MISSING'}`);
console.log(` - Figure 1.2 (Control Plane Topology): ${fig1_2_Base64 ? 'OK (' + (fig1_2_Base64.length / 1024).toFixed(1) + ' KB Base64)' : 'MISSING'}`);
console.log(` - Figure 2.1 (Lifecycle State Machine): ${fig2_1_Base64 ? 'OK (' + (fig2_1_Base64.length / 1024).toFixed(1) + ' KB Base64)' : 'MISSING'}`);
console.log(` - Figure 6.1 (Microservices Pipeline): ${fig6_1_Base64 ? 'OK (' + (fig6_1_Base64.length / 1024).toFixed(1) + ' KB Base64)' : 'MISSING'}`);

// HTML card templates for each diagram
const cardFig1_1 = `
<div class="arch-img-card">
  <div class="arch-img-header">
    <span class="fig-tag">FIGURE 1.1</span>
    <span class="fig-title">Aegis SCM Phase 1 Interactive Operator Interface Architecture, Security Perimeter & JIT Elevation Flow</span>
  </div>
  <div class="arch-img-wrapper">
    <img src="data:image/jpeg;base64,${fig1_1_Base64}" class="arch-img" alt="Phase 1 CLI Flow & Architecture" />
  </div>
  <div class="fig-caption">
    <strong>Figure 1.1:</strong> Architectural blueprint and execution sequence for the <code>@aegis/cli</code> operator interface. Demonstrates fleet discovery, credential resolution via HashiCorp Vault, interactive SCM workbench, the 4 Denied Rights perimeter, and the Phase 1c JIT root elevation lifecycle with demotion.
  </div>
</div>
`;

const cardFig1_2 = `
<div class="arch-img-card">
  <div class="arch-img-header">
    <span class="fig-tag">FIGURE 1.2</span>
    <span class="fig-title">Aegis SCM Control Plane Microservice Topology and Distributed Target Plane</span>
  </div>
  <div class="arch-img-wrapper light-bg">
    <img src="data:image/png;base64,${fig1_2_Base64}" class="arch-img diagram-img" alt="Control Plane Topology" />
  </div>
  <div class="fig-caption">
    <strong>Figure 1.2:</strong> Component interactions across Operator Layer, Control Plane Microservices, Data Storage (Vault / Audit DB), and Target Execution Plane.
  </div>
</div>
`;

const cardFig2_1 = `
<div class="arch-img-card">
  <div class="arch-img-header">
    <span class="fig-tag">FIGURE 2.1</span>
    <span class="fig-title">Deterministic 4-Stage Operational Lifecycle and JIT Elevation State Machine</span>
  </div>
  <div class="arch-img-wrapper light-bg">
    <img src="data:image/png;base64,${fig2_1_Base64}" class="arch-img diagram-img" alt="Lifecycle State Machine" />
  </div>
  <div class="fig-caption">
    <strong>Figure 2.1:</strong> Deterministic 4-stage operational lifecycle state machine: Fleet Discovery, Configuration Snapshot, Vault Resolution, Interactive SCM Workbench, Security Guardrail, and Memory Zeroing upon exit.
  </div>
</div>
`;

const cardFig6_1 = `
<div class="arch-img-card">
  <div class="arch-img-header">
    <span class="fig-tag">FIGURE 6.1</span>
    <span class="fig-title">Aegis SCM Distributed Microservices Cluster & Asynchronous Inspection Pipeline</span>
  </div>
  <div class="arch-img-wrapper">
    <img src="data:image/jpeg;base64,${fig6_1_Base64}" class="arch-img" alt="Microservices Topology" />
  </div>
  <div class="fig-caption">
    <strong>Figure 6.1:</strong> Distributed microservices architecture connecting <code>@aegis/cli</code> through the API Gateway (port 8081) to Policy Service, Assessment Engine, Collector Agents, Finding Service, and the SHA-256 chained Audit Ledger.
  </div>
</div>
`;

// Replace markdown image references with high-res base64 image cards
markdown = markdown.replace(/!\[Figure 1\.1:[^\]]*\]\(diagrams\/aegis-phase1-cli-flow\.jpg\)\s*(\*Figure 1\.1:[^*]*\*)?/g, cardFig1_1);
markdown = markdown.replace(/!\[Figure 1\.2:[^\]]*\]\(diagrams\/aegis-control-plane-topology\.png\)\s*(\*Figure 1\.2:[^*]*\*)?/g, cardFig1_2);
markdown = markdown.replace(/!\[Figure 2\.1:[^\]]*\]\(diagrams\/aegis-operational-lifecycle-statemachine\.png\)\s*(\*Figure 2\.1:[^*]*\*)?/g, cardFig2_1);
markdown = markdown.replace(/!\[Figure 6\.1:[^\]]*\]\(diagrams\/scm-microservices-topology\.jpg\)\s*(\*Figure 6\.1:[^*]*\*)?/g, cardFig6_1);

// Extract Executive Summary and Body cleanly
let executiveSummaryText = '';
const execSummaryMatch = markdown.match(/### Executive Summary([\s\S]*?)### Table of Contents/);
if (execSummaryMatch) {
  executiveSummaryText = execSummaryMatch[1].trim();
}

const firstSectionMarker = '### 1. Architecture & System Topology';
const firstSectionPos = markdown.indexOf(firstSectionMarker);

let markdownBody = markdown;
if (firstSectionPos !== -1) {
  const bodyFromSection1 = markdown.substring(firstSectionPos);
  markdownBody = `### Executive Summary\n\n${executiveSummaryText}\n\n---\n\n${bodyFromSection1}`;
}

// Read vendor JS libraries
const markedJs = fs.readFileSync(path.join(VENDOR_DIR, 'marked.min.js'), 'utf-8');

const escapedMarkdown = JSON.stringify(markdownBody);

// Publication-grade HTML template
const htmlTemplate = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>AEGIS SCM — Phase 1 Technical Report (Phase 1a, 1b, 1c)</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600;700&display=swap');

  @page {
    size: A4 portrait;
    margin: 18mm 15mm 18mm 15mm;
    @top-left {
      content: "AEGIS SCM — Phase 1 Technical Report";
      font-family: 'Inter', sans-serif;
      font-size: 7.5pt;
      font-weight: 600;
      color: #64748b;
      letter-spacing: 0.3px;
    }
    @top-right {
      content: "CONFIDENTIAL · ENGINEERING DELIVERABLE";
      font-family: 'Inter', sans-serif;
      font-size: 7.5pt;
      font-weight: 700;
      color: #0284c7;
      letter-spacing: 0.8px;
    }
    @bottom-left {
      content: "Fleet Discovery, Remote Connectivity, Security Perimeter & JIT Privilege Elevation";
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

  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  body {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    color: #1e293b;
    background: #ffffff;
    line-height: 1.58;
    font-size: 9pt;
    margin: 0;
    padding: 0;
  }

  /* =====================================================================
     COVER PAGE
     ===================================================================== */
  .cover-page {
    page-break-after: always;
    break-after: page;
    min-height: 255mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 24mm 10mm 15mm 10mm;
    box-sizing: border-box;
  }

  .cover-top-ribbon {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid #e2e8f0;
    padding-bottom: 12px;
    margin-bottom: 22px;
  }

  .cover-brand {
    font-size: 13pt;
    font-weight: 800;
    letter-spacing: 2px;
    color: #0f172a;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .cover-brand-icon {
    display: inline-block;
    width: 14px;
    height: 14px;
    background: #0284c7;
    border-radius: 3px;
  }

  .cover-classification {
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 1px;
    color: #0369a1;
    background: #e0f2fe;
    padding: 4px 10px;
    border-radius: 4px;
    text-transform: uppercase;
  }

  .cover-header {
    margin-top: 10px;
  }

  .cover-badge-row {
    display: flex;
    gap: 8px;
    margin-bottom: 16px;
    flex-wrap: wrap;
  }

  .cover-badge {
    display: inline-block;
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 0.8px;
    padding: 4px 10px;
    border-radius: 4px;
    text-transform: uppercase;
  }

  .cover-badge-primary {
    background: #0f172a;
    color: #38bdf8;
  }

  .cover-badge-success {
    background: #14532d;
    color: #4ade80;
  }

  .cover-badge-danger {
    background: #7f1d1d;
    color: #fca5a5;
  }

  .cover-badge-neutral {
    background: #f1f5f9;
    color: #475569;
    border: 1px solid #cbd5e1;
  }

  .cover-title {
    font-size: 26pt;
    font-weight: 900;
    color: #0f172a;
    line-height: 1.15;
    margin: 0 0 10px 0;
    letter-spacing: -0.5px;
  }

  .cover-title span {
    color: #0284c7;
  }

  .cover-subtitle {
    font-size: 13pt;
    font-weight: 500;
    color: #475569;
    line-height: 1.4;
    margin: 0 0 20px 0;
  }

  .cover-meta-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin: 20px 0;
  }

  .cover-meta-box {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-left: 3px solid #0284c7;
    padding: 10px 14px;
    border-radius: 0 6px 6px 0;
  }

  .cover-meta-box.highlight {
    border-left-color: #16a34a;
    background: #f0fdf4;
  }

  .cover-meta-label {
    font-size: 7.5pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: #64748b;
    margin-bottom: 2px;
  }

  .cover-meta-box.highlight .cover-meta-label {
    color: #15803d;
  }

  .cover-meta-val {
    font-size: 9pt;
    font-weight: 600;
    color: #0f172a;
  }

  .cover-abstract {
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-left: 4px solid #0f172a;
    padding: 14px 18px;
    border-radius: 0 8px 8px 0;
    margin-top: 15px;
    font-size: 8.5pt;
    color: #334155;
    line-height: 1.55;
  }

  .cover-abstract strong {
    color: #0f172a;
    font-size: 9pt;
    display: block;
    margin-bottom: 6px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .cover-footer {
    border-top: 1px solid #e2e8f0;
    padding-top: 14px;
    font-size: 7.5pt;
    color: #64748b;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .cover-footer-left {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .cover-footer-right {
    text-align: right;
    font-weight: 600;
    color: #0f172a;
  }

  /* =====================================================================
     TABLE OF CONTENTS PAGE
     ===================================================================== */
  .toc-page {
    page-break-after: always;
    break-after: page;
    padding: 10mm 5mm 15mm 5mm;
  }

  .toc-header {
    border-bottom: 2px solid #0284c7;
    padding-bottom: 8px;
    margin-bottom: 20px;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }

  .toc-title {
    font-size: 17pt;
    font-weight: 800;
    color: #0f172a;
    margin: 0;
  }

  .toc-subtitle {
    font-size: 8pt;
    font-weight: 500;
    color: #64748b;
  }

  .toc-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .toc-item {
    display: flex;
    align-items: baseline;
    font-size: 9pt;
    text-decoration: none;
    color: inherit;
  }

  .toc-item-major {
    font-weight: 700;
    color: #0f172a;
    margin-top: 6px;
    padding-bottom: 4px;
    border-bottom: 1px dotted #cbd5e1;
  }

  .toc-item-major .toc-num {
    color: #0284c7;
    font-weight: 800;
    width: 26px;
    display: inline-block;
  }

  .toc-item-sub {
    padding-left: 28px;
    font-weight: 400;
    color: #475569;
    font-size: 8.5pt;
    border-bottom: 1px dotted #f1f5f9;
    padding-bottom: 2px;
  }

  .toc-leader {
    flex-grow: 1;
    border-bottom: 1px dotted #cbd5e1;
    margin: 0 8px;
    height: 1px;
  }

  .toc-page-num {
    font-weight: 600;
    font-family: 'JetBrains Mono', monospace;
    font-size: 8pt;
    color: #64748b;
  }

  /* =====================================================================
     MAIN BODY TYPOGRAPHY & SECTIONS
     ===================================================================== */
  h1, h2 {
    display: none;
  }

  h3 {
    font-size: 13pt;
    font-weight: 800;
    color: #0f172a;
    border-bottom: 2px solid #0284c7;
    background: #f8fafc;
    padding: 8px 12px;
    margin-top: 26px;
    margin-bottom: 14px;
    border-radius: 4px 4px 0 0;
    page-break-before: always;
    break-before: page;
    page-break-after: avoid;
    break-after: avoid;
  }

  /* First h3 after TOC should not force a blank page */
  #markdown-container > h3:first-child {
    page-break-before: avoid !important;
    break-before: avoid !important;
    margin-top: 0;
  }

  /* Conclusion section follows section 9 naturally */
  h3:last-of-type {
    page-break-before: avoid !important;
    break-before: avoid !important;
  }

  h4 {
    font-size: 10.5pt;
    font-weight: 700;
    color: #0369a1;
    margin-top: 18px;
    margin-bottom: 8px;
    border-left: 3px solid #0284c7;
    padding-left: 8px;
    page-break-after: avoid;
    break-after: avoid;
  }

  h5 {
    font-size: 9.5pt;
    font-weight: 600;
    color: #334155;
    margin-top: 12px;
    margin-bottom: 6px;
    page-break-after: avoid;
    break-after: avoid;
  }

  p {
    margin: 0 0 10px 0;
    text-align: justify;
    line-height: 1.58;
  }

  ul, ol {
    margin: 0 0 12px 0;
    padding-left: 20px;
  }

  li {
    margin-bottom: 4px;
    line-height: 1.52;
  }

  blockquote {
    background: #f0fdf4;
    border-left: 4px solid #16a34a;
    padding: 8px 14px;
    margin: 12px 0;
    color: #166534;
    border-radius: 0 6px 6px 0;
    font-size: 8.5pt;
  }

  hr {
    border: none;
    border-top: 1px solid #e2e8f0;
    margin: 18px 0;
  }

  /* =====================================================================
     TABLES
     ===================================================================== */
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 14px 0;
    font-size: 8pt;
    page-break-inside: avoid;
    break-inside: avoid;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    overflow: hidden;
  }

  th, td {
    padding: 6px 10px;
    border: 1px solid #cbd5e1;
    text-align: left;
    vertical-align: top;
  }

  th {
    background: #0f172a;
    color: #ffffff;
    font-weight: 700;
    font-size: 8pt;
    letter-spacing: 0.3px;
    border-color: #334155;
  }

  tr:nth-child(even) td {
    background: #f8fafc;
  }

  tr {
    page-break-inside: avoid;
    break-inside: avoid;
  }

  td code {
    font-family: 'JetBrains Mono', monospace;
    font-weight: 600;
    color: #0369a1;
    background: #f0f9ff;
    border: 1px solid #bae6fd;
    padding: 1px 4px;
    border-radius: 3px;
  }

  /* =====================================================================
     CODE BLOCKS & TERMINAL OUTPUT
     ===================================================================== */
  pre {
    background: #090d16;
    color: #e2e8f0;
    padding: 12px 14px;
    border-radius: 6px;
    font-family: 'JetBrains Mono', Consolas, Monaco, monospace;
    font-size: 7.5pt;
    line-height: 1.45;
    overflow-x: auto;
    margin: 12px 0;
    border: 1px solid #1e293b;
    page-break-inside: avoid;
    break-inside: avoid;
    white-space: pre-wrap;
    word-break: break-all;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
  }

  code {
    font-family: 'JetBrains Mono', Consolas, Monaco, monospace;
    font-size: 8pt;
    background: #f1f5f9;
    color: #0f172a;
    padding: 1px 4px;
    border-radius: 4px;
    border: 1px solid #e2e8f0;
  }

  pre code {
    background: transparent;
    color: inherit;
    padding: 0;
    border: none;
    font-size: 7.5pt;
  }

  pre code.language-json {
    color: #38bdf8;
  }

  /* =====================================================================
     TERMINAL CARDS & VIOLATION BANNERS
     ===================================================================== */
  .terminal-snapshot-card {
    margin: 16px 0;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid #1e293b;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
    background: #090d16;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .terminal-card-header {
    background: #0f172a;
    border-bottom: 1px solid #1e293b;
    padding: 7px 12px;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .terminal-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    display: inline-block;
  }

  .terminal-dot.red { background: #ef4444; }
  .terminal-dot.yellow { background: #eab308; }
  .terminal-dot.green { background: #22c55e; }

  .terminal-title {
    margin-left: 8px;
    font-size: 7.5pt;
    font-family: 'JetBrains Mono', monospace;
    color: #94a3b8;
    font-weight: 500;
    letter-spacing: 0.3px;
  }

  .terminal-snapshot-card pre {
    margin: 0;
    border: none;
    border-radius: 0;
    background: transparent;
    color: #38bdf8;
    font-size: 7.5pt;
    line-height: 1.45;
    box-shadow: none;
  }

  .denied-banner-card {
    margin: 16px 0;
    border-radius: 8px;
    overflow: hidden;
    border: 1.5px solid #dc2626;
    box-shadow: 0 4px 14px rgba(220, 38, 38, 0.15);
    background: #110505;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .denied-card-header {
    background: #450a0a;
    border-bottom: 1px solid #991b1b;
    padding: 7px 12px;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .denied-icon {
    font-size: 8.5pt;
  }

  .denied-title {
    font-size: 7.5pt;
    font-family: 'Inter', sans-serif;
    color: #fca5a5;
    font-weight: 700;
    letter-spacing: 0.5px;
    text-transform: uppercase;
  }

  .denied-banner-card pre {
    margin: 0;
    border: none;
    border-radius: 0;
    background: transparent;
    color: #fca5a5;
    font-size: 7.5pt;
    line-height: 1.45;
    box-shadow: none;
  }

  /* =====================================================================
     HIGH-RES ARCHITECTURAL FIGURE CARDS
     ===================================================================== */
  .arch-img-card {
    margin: 18px 0;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
    overflow: hidden;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .arch-img-header {
    background: #0f172a;
    color: #ffffff;
    padding: 8px 14px;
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
    letter-spacing: 1px;
    padding: 2px 8px;
    border-radius: 3px;
  }

  .fig-title {
    font-size: 8.5pt;
    font-weight: 600;
    color: #f8fafc;
  }

  .arch-img-wrapper {
    background: #0b0f19;
    text-align: center;
    padding: 10px;
  }

  .arch-img-wrapper.light-bg {
    background: #ffffff;
    padding: 14px;
    border-bottom: 1px solid #e2e8f0;
  }

  .arch-img {
    max-width: 100%;
    max-height: 480px;
    height: auto;
    display: block;
    margin: 0 auto;
    border-radius: 4px;
  }

  .arch-img.diagram-img {
    max-height: 380px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.06);
    border: 1px solid #e2e8f0;
  }

  .fig-caption {
    background: #f8fafc;
    border-top: 1px solid #e2e8f0;
    padding: 8px 14px;
    font-size: 7.5pt;
    color: #475569;
    line-height: 1.45;
  }

  .badge-pass {
    background: #dcfce7;
    color: #15803d;
    padding: 2px 7px;
    border-radius: 4px;
    font-weight: 700;
    font-size: 7.5pt;
    display: inline-block;
    border: 1px solid #86efac;
  }
</style>
<script>${markedJs}</script>
</head>
<body>

<!-- =====================================================================
     PAGE 1: PUBLICATION-GRADE COVER PAGE
     ===================================================================== -->
<div class="cover-page">
  <div class="cover-top">
    <div class="cover-top-ribbon">
      <div class="cover-brand">
        <span class="cover-brand-icon"></span>
        AEGIS SCM
      </div>
      <div class="cover-classification">CONFIDENTIAL · ENGINEERING DELIVERABLE</div>
    </div>

    <div class="cover-header">
      <div class="cover-badge-row">
        <span class="cover-badge cover-badge-primary">PHASE 1 SPECIFICATION</span>
        <span class="cover-badge cover-badge-success">128/128 TESTS PASS</span>
        <span class="cover-badge cover-badge-danger">ZERO-MUTATION PERIMETER</span>
        <span class="cover-badge cover-badge-neutral">JIT PRIVILEGE ELEVATION</span>
      </div>

      <div class="cover-title">
        AEGIS SCM — <span>Phase 1 Technical Report</span>
      </div>
      <div class="cover-subtitle">
        Fleet Discovery, Remote Connectivity, Security Perimeter &amp; JIT Privilege Elevation
      </div>
    </div>

    <div class="cover-meta-grid">
      <div class="cover-meta-box">
        <div class="cover-meta-label">Document ID</div>
        <div class="cover-meta-val">AEGIS-TR-2026-PHASE1-v1.3</div>
      </div>
      <div class="cover-meta-box highlight">
        <div class="cover-meta-label">Verification Attestation</div>
        <div class="cover-meta-val">128 / 128 Passed (21 Test Suites)</div>
      </div>
      <div class="cover-meta-box">
        <div class="cover-meta-label">Component Scope</div>
        <div class="cover-meta-val">@aegis/cli (backend/apps/aegis-cli)</div>
      </div>
      <div class="cover-meta-box">
        <div class="cover-meta-label">Target Platform</div>
        <div class="cover-meta-val">Aegis SCM Microservices Fabric</div>
      </div>
      <div class="cover-meta-box">
        <div class="cover-meta-label">Classification</div>
        <div class="cover-meta-val">Engineering Architecture &amp; Operational Deliverable</div>
      </div>
      <div class="cover-meta-box">
        <div class="cover-meta-label">Cryptographic Invariant</div>
        <div class="cover-meta-val">SHA-256 Ledger &amp; Rule 5 Memory Zeroing</div>
      </div>
      <div class="cover-meta-box">
        <div class="cover-meta-label">Target Environments</div>
        <div class="cover-meta-val">Linux (RHEL/Ubuntu), Windows, PostgreSQL, K8s</div>
      </div>
      <div class="cover-meta-box">
        <div class="cover-meta-label">Compliance Baselines</div>
        <div class="cover-meta-val">CIS v8, NIST SP 800-53 Rev. 5, PCI-DSS 4.0</div>
      </div>
    </div>

    <div class="cover-abstract">
      <strong>Executive Architectural Abstract</strong>
      In Phase 1 of the Aegis SCM Operator Interface initiative, we designed, qualified, and delivered a production-grade interactive Command Line Interface (<code>@aegis/cli</code>) that provides SecOps engineers and compliance auditors with cryptographically attested access to remote fleet infrastructure. The architecture enforces a strict <strong>Zero-Mutation Read-Only Invariant</strong> (denying file creation/writes, permission/ACL modifications, file deletions, and unmanaged privilege escalation) while introducing a policy-governed <strong>Just-In-Time (JIT) root elevation mechanism (Phase 1c)</strong> backed by HashiCorp Vault ephemeral secrets, mandatory business justifications, and tamper-evident SHA-256 audit chaining.
    </div>
  </div>

  <div class="cover-footer">
    <div class="cover-footer-left">
      <span>Aegis SCM Enterprise Engineering Division · Core Platform &amp; SecOps Group</span>
      <span>Tamper-evident SHA-256 hash-chained session integrity verified.</span>
    </div>
    <div class="cover-footer-right">
      <span>OCTOBER 2026</span>
    </div>
  </div>
</div>

<!-- =====================================================================
     PAGE 2: TABLE OF CONTENTS
     ===================================================================== -->
<div class="toc-page">
  <div class="toc-header">
    <div class="toc-title">Table of Contents</div>
    <div class="toc-subtitle">AEGIS SCM Phase 1 Technical Specification &amp; Qualification Report</div>
  </div>

  <div class="toc-list">
    <div class="toc-item toc-item-major">
      <span class="toc-num"></span><span>Executive Summary</span>
      <span class="toc-leader"></span><span class="toc-page-num">3</span>
    </div>

    <div class="toc-item toc-item-major">
      <span class="toc-num">1.</span><span>Architecture &amp; System Topology</span>
      <span class="toc-leader"></span><span class="toc-page-num">4</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Figure 1.1: Interactive CLI Architecture &amp; JIT Flow</span>
      <span class="toc-leader"></span><span class="toc-page-num">4</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Figure 1.2: Control Plane Microservice Topology</span>
      <span class="toc-leader"></span><span class="toc-page-num">5</span>
    </div>

    <div class="toc-item toc-item-major">
      <span class="toc-num">2.</span><span>End-to-End Operational Lifecycle (Phase 1a)</span>
      <span class="toc-leader"></span><span class="toc-page-num">6</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Figure 2.1: 4-Stage Operational Lifecycle State Machine</span>
      <span class="toc-leader"></span><span class="toc-page-num">6</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Stage 1: Fleet Discovery &amp; Interactive Search</span>
      <span class="toc-leader"></span><span class="toc-page-num">7</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Stage 2: System Configuration &amp; Security Posture Snapshot</span>
      <span class="toc-leader"></span><span class="toc-page-num">7</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Stage 3: Authorization Gate &amp; Vault Handshake</span>
      <span class="toc-leader"></span><span class="toc-page-num">8</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Stage 4: Live Device Shell &amp; SCM Workbench</span>
      <span class="toc-leader"></span><span class="toc-page-num">8</span>
    </div>

    <div class="toc-item toc-item-major">
      <span class="toc-num">3.</span><span>Phase 1c: JIT Privilege Elevation Workflow</span>
      <span class="toc-leader"></span><span class="toc-page-num">9</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>3.1 Mandatory Business Justification Gate</span>
      <span class="toc-leader"></span><span class="toc-page-num">9</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>3.2 Three-Stage JIT Authorization and Credential Flow</span>
      <span class="toc-leader"></span><span class="toc-page-num">9</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>3.3 Elevated Session State &amp; Read-Only Telemetry</span>
      <span class="toc-leader"></span><span class="toc-page-num">10</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>3.4 Demotion and Credential Destruction Protocols</span>
      <span class="toc-leader"></span><span class="toc-page-num">10</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>3.5 Security Model Reconciliation &amp; Invariant Synthesis</span>
      <span class="toc-leader"></span><span class="toc-page-num">11</span>
    </div>

    <div class="toc-item toc-item-major">
      <span class="toc-num">4.</span><span>Terminal Stream &amp; Transport Engineering (Phase 1b)</span>
      <span class="toc-leader"></span><span class="toc-page-num">12</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Windows Node.js Stream Buffering &amp; Atomic Line Readers</span>
      <span class="toc-leader"></span><span class="toc-page-num">12</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Dual-Mode Transport Plane: Live SSH2 &amp; Simulation Engine</span>
      <span class="toc-leader"></span><span class="toc-page-num">12</span>
    </div>

    <div class="toc-item toc-item-major">
      <span class="toc-num">5.</span><span>Strict SCM Security Perimeter: The 4 Denied Rights</span>
      <span class="toc-leader"></span><span class="toc-page-num">13</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Rule 1: Denied File Mutations (FILE_WRITE)</span>
      <span class="toc-leader"></span><span class="toc-page-num">13</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Rule 2: Denied Permission &amp; ACL Modifications (PERMISSION_MODIFY)</span>
      <span class="toc-leader"></span><span class="toc-page-num">14</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Rule 3: Denied Deletions &amp; Unlinking (FILE_DELETE)</span>
      <span class="toc-leader"></span><span class="toc-page-num">14</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Rule 4: Denied Direct Root Login &amp; Unmanaged Escalation (ROOT_ESCALATION)</span>
      <span class="toc-leader"></span><span class="toc-page-num">14</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Incident Interception &amp; Centralized Audit Ledger Emission</span>
      <span class="toc-leader"></span><span class="toc-page-num">15</span>
    </div>

    <div class="toc-item toc-item-major">
      <span class="toc-num">6.</span><span>Microservices Inspection Pipeline Integration</span>
      <span class="toc-leader"></span><span class="toc-page-num">16</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Figure 6.1: Microservices Pipeline &amp; Asynchronous Broker</span>
      <span class="toc-leader"></span><span class="toc-page-num">16</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>5-Stage Assessment Execution Flow</span>
      <span class="toc-leader"></span><span class="toc-page-num">17</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>Interactive SCM Commands Reference Table</span>
      <span class="toc-leader"></span><span class="toc-page-num">18</span>
    </div>

    <div class="toc-item toc-item-major">
      <span class="toc-num">7.</span><span>Memory Zeroing &amp; Cryptographic Hygiene Protocols</span>
      <span class="toc-leader"></span><span class="toc-page-num">19</span>
    </div>

    <div class="toc-item toc-item-major">
      <span class="toc-num">8.</span><span>Verification, Test Suites &amp; Qualification Matrix</span>
      <span class="toc-leader"></span><span class="toc-page-num">20</span>
    </div>
    <div class="toc-item toc-item-sub">
      <span>12-Suite Invariant Matrix (128/128 Tests Passing)</span>
      <span class="toc-leader"></span><span class="toc-page-num">20</span>
    </div>

    <div class="toc-item toc-item-major">
      <span class="toc-num">9.</span><span>Consistency Review &amp; Documentation Corrections</span>
      <span class="toc-leader"></span><span class="toc-page-num">21</span>
    </div>

    <div class="toc-item toc-item-major">
      <span class="toc-num"></span><span>Conclusion &amp; Phase 1 Deliverables Sign-off</span>
      <span class="toc-leader"></span><span class="toc-page-num">21</span>
    </div>
  </div>
</div>

<!-- =====================================================================
     MAIN BODY CONTAINER (MARKDOWN PARSED)
     ===================================================================== -->
<div id="markdown-container"></div>

<script>
  const rawMarkdown = ${escapedMarkdown};

  const renderer = new marked.Renderer();
  
  renderer.code = function(token) {
    let text = typeof token === 'object' ? token.text : token;
    let lang = typeof token === 'object' ? token.lang : arguments[1];
    
    // Check if this is the ASCII Snapshot Card (Section 2)
    if (text.includes('AEGIS SCM — SYSTEM CONFIGURATION & SECURITY POSTURE SNAPSHOT')) {
      return '<div class="terminal-snapshot-card"><div class="terminal-card-header"><span class="terminal-dot red"></span><span class="terminal-dot yellow"></span><span class="terminal-dot green"></span><span class="terminal-title">AEGIS SCM Fleet Inspector — Target Configuration Snapshot</span></div><pre><code>' + escapeHtml(text) + '</code></pre></div>';
    }
    
    // Check if this is the Access Denied Banner (Section 5)
    if (text.includes('ACCESS DENIED: SCM POLICY VIOLATION')) {
      return '<div class="denied-banner-card"><div class="denied-card-header"><span class="denied-icon">🛑</span><span class="denied-title">CRITICAL SECURITY INTERCEPTION — ZERO-MUTATION INVARIANT ENFORCED</span></div><pre><code>' + escapeHtml(text) + '</code></pre></div>';
    }

    // Check if this is the 5-Stage Assessment Execution Flow (Section 6)
    if (text.includes('[1/5] Querying Policy Service')) {
      return '<div class="terminal-snapshot-card"><div class="terminal-card-header"><span class="terminal-dot red"></span><span class="terminal-dot yellow"></span><span class="terminal-dot green"></span><span class="terminal-title">Aegis SCM 5-Stage Automated Assessment Pipeline Execution</span></div><pre><code>' + escapeHtml(text) + '</code></pre></div>';
    }

    // Check if this is the Test Execution Summary (Section 8)
    if (text.includes('npm test') || text.includes('tests 128')) {
      return '<div class="terminal-snapshot-card"><div class="terminal-card-header"><span class="terminal-dot red"></span><span class="terminal-dot yellow"></span><span class="terminal-dot green"></span><span class="terminal-title">Automated Verification Test Suite Output (21 Suites / 128 Tests)</span></div><pre><code>' + escapeHtml(text) + '</code></pre></div>';
    }

    return '<pre><code class="language-' + (lang || '') + '">' + escapeHtml(text) + '</code></pre>';
  };

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  marked.setOptions({
    renderer: renderer,
    gfm: true,
    breaks: false
  });

  document.getElementById('markdown-container').innerHTML = marked.parse(rawMarkdown);

  // Style PASS badges in tables
  const cells = document.querySelectorAll('td');
  cells.forEach(td => {
    if (td.textContent.trim() === 'PASS') {
      td.innerHTML = '<span class="badge-pass">✔ PASS</span>';
    }
  });
</script>

</body>
</html>
`;

// Write the compiled HTML
fs.writeFileSync(HTML_FILE, htmlTemplate, 'utf-8');
console.log('Wrote publication-grade HTML to:', HTML_FILE);

// Find Chrome or Edge executable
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
console.log('Generating PDF via headless engine...');

const chromeCmd = `"${browserExe}" --headless=new --disable-gpu --run-all-compositor-stages-before-draw --virtual-time-budget=10000 --print-to-pdf="${PDF_FILE}" "${HTML_FILE}"`;

try {
  execSync(chromeCmd, { stdio: 'inherit', timeout: 60000 });
  
  if (fs.existsSync(PDF_FILE)) {
    const stats = fs.statSync(PDF_FILE);
    console.log(`=============================================================`);
    console.log(`PDF Generated Successfully: ${PDF_FILE}`);
    console.log(`File Size: ${(stats.size / 1024).toFixed(2)} KB (${stats.size} bytes)`);
    console.log(`=============================================================`);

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
