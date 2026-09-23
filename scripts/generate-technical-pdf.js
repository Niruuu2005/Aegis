/**
 * AEGIS SCM — Publication-Grade Technical Architecture & Comparison PDF Generator
 * 
 * Compiles docs/AEGIS_Technical_Architecture_and_Comparison.md, inlines vector SVG diagrams,
 * renders Mermaid diagrams into vector graphics, and outputs docs/AEGIS_Technical_Architecture_and_Comparison.pdf.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(REPO_ROOT, 'docs');
const MD_FILE = path.join(DOCS_DIR, 'AEGIS_Technical_Architecture_and_Comparison.md');
const HTML_FILE = path.join(DOCS_DIR, 'AEGIS_Technical_Architecture_and_Comparison.html');
const PDF_FILE = path.join(DOCS_DIR, 'AEGIS_Technical_Architecture_and_Comparison.pdf');
const VENDOR_DIR = path.join(__dirname, 'vendor');

// Read files
console.log('Reading technical architecture document:', MD_FILE);
let markdown = fs.readFileSync(MD_FILE, 'utf-8');

// Load high-resolution generated JPG images as Base64 data URLs
const arconJpgPath = path.join(DOCS_DIR, 'diagrams', 'arcon-scm-architecture.jpg');
const aegisJpgPath = path.join(DOCS_DIR, 'diagrams', 'aegis-scm-architecture.jpg');
const compJpgPath = path.join(DOCS_DIR, 'diagrams', 'architectural-comparison.jpg');
const erdJpgPath = path.join(DOCS_DIR, 'diagrams', 'aegis-erd-schema-model.jpg');

const arconBase64 = fs.existsSync(arconJpgPath) ? fs.readFileSync(arconJpgPath).toString('base64') : '';
const aegisBase64 = fs.existsSync(aegisJpgPath) ? fs.readFileSync(aegisJpgPath).toString('base64') : '';
const compBase64 = fs.existsSync(compJpgPath) ? fs.readFileSync(compJpgPath).toString('base64') : '';
const erdBase64 = fs.existsSync(erdJpgPath) ? fs.readFileSync(erdJpgPath).toString('base64') : '';

// Replace markdown image references with high-res base64 image containers
if (aegisBase64) {
  markdown = markdown.replace(
    /!\[AEGIS Architectural Topology\]\(diagrams\/aegis-scm-architecture\.jpg\)/g,
    `<div class="arch-img-container"><img src="data:image/jpeg;base64,${aegisBase64}" class="arch-img" /><div class="figure-caption"><strong>Figure 0.1:</strong> AEGIS SCM End-to-End Enterprise Architectural Topology</div></div>`
  );
  markdown = markdown.replace(
    /!\[AEGIS SCM Architecture Blueprint\]\(diagrams\/aegis-scm-architecture\.jpg\)/g,
    `<div class="arch-img-container"><img src="data:image/jpeg;base64,${aegisBase64}" class="arch-img" /><div class="figure-caption"><strong>Figure 1.2:</strong> AEGIS SCM Cloud-Native Microservice Architecture Blueprint</div></div>`
  );
}

if (arconBase64) {
  markdown = markdown.replace(
    /!\[ARCON SCM Architecture Blueprint\]\(diagrams\/arcon-scm-architecture\.jpg\)/g,
    `<div class="arch-img-container"><img src="data:image/jpeg;base64,${arconBase64}" class="arch-img" /><div class="figure-caption"><strong>Figure 1.1:</strong> Commercial ARCON SCM Enterprise Architecture Blueprint</div></div>`
  );
}

if (compBase64) {
  markdown = markdown.replace(
    /!\[Architectural Comparison: ARCON SCM vs\. AEGIS SCM\]\(diagrams\/architectural-comparison\.jpg\)/g,
    `<div class="arch-img-container"><img src="data:image/jpeg;base64,${compBase64}" class="arch-img" /><div class="figure-caption"><strong>Figure 1.3:</strong> Architectural Layer Comparison — Commercial ARCON SCM vs. AEGIS SCM</div></div>`
  );
}

if (erdBase64) {
  markdown = markdown.replace(
    /!\[AEGIS Entity Relationship Model\]\(diagrams\/aegis-erd-schema-model\.jpg\)/g,
    `<div class="arch-img-container"><img src="data:image/jpeg;base64,${erdBase64}" class="arch-img" /><div class="figure-caption"><strong>Figure 2.1:</strong> AEGIS PostgreSQL 16 Relational Entity Relationship Diagram (ERD)</div></div>`
  );
}

// Read vendor JS libraries
const markedJs = fs.readFileSync(path.join(VENDOR_DIR, 'marked.min.js'), 'utf-8');
const mermaidJs = fs.readFileSync(path.join(VENDOR_DIR, 'mermaid.min.js'), 'utf-8');

// Escape markdown content for safe JSON embedding in HTML
const escapedMarkdown = JSON.stringify(markdown);

// HTML Template
const htmlTemplate = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>AEGIS SCM — Comprehensive Technical Architecture & Functionality Comparison</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap');

  @page {
    size: A4 portrait;
    margin: 18mm 14mm 18mm 14mm;
    @bottom-right {
      content: counter(page);
      font-family: 'Inter', sans-serif;
      font-size: 8.5pt;
      color: #64748b;
    }
    @bottom-left {
      content: "AEGIS SCM v2.4 · Technical Architecture & Comparison";
      font-family: 'Inter', sans-serif;
      font-size: 8.5pt;
      color: #64748b;
    }
  }

  * {
    box-sizing: border-box;
  }

  body {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    color: #1e293b;
    background: #ffffff;
    line-height: 1.55;
    font-size: 9.5pt;
    margin: 0;
    padding: 0;
  }

  /* Cover Page */
  .cover-page {
    page-break-after: always;
    break-after: page;
    min-height: 250mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 30mm 15mm 20mm 15mm;
  }

  .cover-header {
    border-bottom: 3px solid #0284c7;
    padding-bottom: 20px;
  }

  .cover-badge {
    display: inline-block;
    background: #0f172a;
    color: #38bdf8;
    font-size: 9pt;
    font-weight: 700;
    letter-spacing: 1.2px;
    padding: 6px 14px;
    border-radius: 6px;
    text-transform: uppercase;
    margin-bottom: 16px;
  }

  .cover-title {
    font-size: 26pt;
    font-weight: 800;
    color: #0f172a;
    line-height: 1.15;
    margin: 0 0 12px 0;
  }

  .cover-subtitle {
    font-size: 13pt;
    font-weight: 500;
    color: #475569;
    line-height: 1.4;
    margin: 0;
  }

  .cover-meta-table {
    width: 100%;
    margin-top: 30px;
    border-collapse: collapse;
  }

  .cover-meta-table td {
    padding: 8px 12px;
    font-size: 9.5pt;
    border: 1px solid #e2e8f0;
  }

  .cover-meta-table td.label {
    font-weight: 600;
    color: #334155;
    background: #f8fafc;
    width: 25%;
  }

  .cover-meta-table td.value {
    color: #0f172a;
    font-weight: 500;
  }

  .cover-abstract {
    background: #f0fdf4;
    border-left: 4px solid #16a34a;
    padding: 16px 20px;
    border-radius: 0 8px 8px 0;
    margin-top: 25px;
    font-size: 9.5pt;
    color: #14532d;
  }

  .cover-footer {
    border-top: 1px solid #e2e8f0;
    padding-top: 15px;
    font-size: 8.5pt;
    color: #64748b;
    display: flex;
    justify-content: space-between;
  }

  /* Table of Contents */
  .toc-page {
    page-break-after: always;
    break-after: page;
    padding: 10mm 5mm 15mm 5mm;
  }

  .toc-title {
    font-size: 18pt;
    font-weight: 700;
    color: #0f172a;
    border-bottom: 2px solid #0284c7;
    padding-bottom: 8px;
    margin-bottom: 20px;
  }

  .toc-item {
    display: flex;
    justify-content: space-between;
    padding: 6px 0;
    border-bottom: 1px dotted #cbd5e1;
    font-size: 10pt;
  }

  .toc-item.level-2 {
    font-weight: 600;
    color: #0f172a;
    margin-top: 6px;
  }

  .toc-item.level-3 {
    padding-left: 20px;
    font-weight: 400;
    color: #475569;
    font-size: 9pt;
  }

  /* Main Document Typography */
  h1 {
    font-size: 20pt;
    font-weight: 800;
    color: #0f172a;
    margin-top: 0;
    margin-bottom: 16px;
    display: none; /* Handled in cover */
  }

  h2 {
    font-size: 15pt;
    font-weight: 700;
    color: #0f172a;
    border-bottom: 2px solid #0284c7;
    padding-bottom: 6px;
    margin-top: 24px;
    margin-bottom: 12px;
    page-break-before: always;
    break-before: page;
    page-break-after: avoid;
    break-after: avoid;
  }

  h2:first-of-type {
    page-break-before: avoid;
    break-before: avoid;
  }

  h3 {
    font-size: 11.5pt;
    font-weight: 700;
    color: #0369a1;
    margin-top: 18px;
    margin-bottom: 8px;
    page-break-after: avoid;
    break-after: avoid;
  }

  h4 {
    font-size: 10pt;
    font-weight: 600;
    color: #334155;
    margin-top: 14px;
    margin-bottom: 6px;
    page-break-after: avoid;
    break-after: avoid;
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

  blockquote {
    background: #f8fafc;
    border-left: 4px solid #0284c7;
    padding: 10px 14px;
    margin: 12px 0;
    color: #334155;
    border-radius: 0 6px 6px 0;
    font-style: italic;
  }

  hr {
    border: none;
    border-top: 1px solid #e2e8f0;
    margin: 20px 0;
  }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 14px 0;
    font-size: 8.5pt;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  th, td {
    padding: 6px 9px;
    border: 1px solid #cbd5e1;
    text-align: left;
    vertical-align: top;
  }

  th {
    background: #f1f5f9;
    font-weight: 700;
    color: #0f172a;
    border-bottom: 2px solid #94a3b8;
  }

  tr:nth-child(even) td {
    background: #f8fafc;
  }

  tr {
    page-break-inside: avoid;
    break-inside: avoid;
  }

  /* Code Blocks */
  pre {
    background: #0f172a;
    color: #e2e8f0;
    padding: 12px 14px;
    border-radius: 6px;
    font-family: 'JetBrains Mono', Consolas, Monaco, monospace;
    font-size: 8pt;
    line-height: 1.4;
    overflow-x: auto;
    margin: 12px 0;
    border: 1px solid #334155;
    page-break-inside: avoid;
    break-inside: avoid;
    white-space: pre-wrap;
    word-break: break-all;
  }

  code {
    font-family: 'JetBrains Mono', Consolas, Monaco, monospace;
    font-size: 8.5pt;
    background: #f1f5f9;
    color: #0f172a;
    padding: 2px 5px;
    border-radius: 4px;
    border: 1px solid #e2e8f0;
  }

  pre code {
    background: transparent;
    color: inherit;
    padding: 0;
    border: none;
  }

  /* Diagram & Image Styling */
  .arch-img-container,
  .arch-svg-container {
    margin: 18px 0;
    text-align: center;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .arch-img {
    max-width: 100%;
    height: auto;
    border-radius: 8px;
    border: 1.5px solid #334155;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.25);
    display: block;
    margin: 0 auto;
  }

  .svg-wrapper {
    background: #0b0f19;
    padding: 10px;
    border-radius: 8px;
    border: 1px solid #334155;
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
  }

  .svg-wrapper svg {
    max-width: 100%;
    height: auto;
    display: block;
  }

  .figure-caption {
    font-size: 8.5pt;
    color: #64748b;
    margin-top: 6px;
    font-style: italic;
  }

  /* Mermaid Diagrams */
  .mermaid-diagram-container {
    margin: 16px 0;
    text-align: center;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .mermaid {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 12px;
    display: inline-block;
    max-width: 100%;
  }

  .mermaid svg {
    max-width: 100% !important;
    height: auto !important;
  }
</style>
<script>${markedJs}</script>
<script>${mermaidJs}</script>
</head>
<body>

<!-- Cover Page -->
<div class="cover-page">
  <div class="cover-header">
    <div class="cover-badge">Enterprise Architectural Specification</div>
    <div class="cover-title">AEGIS SCM</div>
    <div class="cover-subtitle">Comprehensive Technical Architecture &amp; Functionality Comparison</div>
  </div>

  <table class="cover-meta-table">
    <tr>
      <td class="label">Document ID</td>
      <td class="value">AEGIS-ARCH-SPEC-2026-v2.4</td>
      <td class="label">Classification</td>
      <td class="value">Engineering Architecture Reference</td>
    </tr>
    <tr>
      <td class="label">Platform Version</td>
      <td class="value">AEGIS Enterprise Core v2.4</td>
      <td class="label">Stack Core</td>
      <td class="value">React 18 / Node.js 20+ / PostgreSQL 16</td>
    </tr>
    <tr>
      <td class="label">Status Date</td>
      <td class="value">September 2026</td>
      <td class="label">Target Scopes</td>
      <td class="value">Linux (RHEL/Ubuntu), Windows Server, PostgreSQL, K8s</td>
    </tr>
    <tr>
      <td class="label">Reference Baseline</td>
      <td class="value">ARCON SCM Commercial Architecture</td>
      <td class="label">Compliance Benchmarks</td>
      <td class="value">CIS v8 L1/L2, NIST 800-53, PCI-DSS 4.0, ISO 27001</td>
    </tr>
  </table>

  <div class="cover-abstract">
    <strong>Executive Architectural Summary:</strong><br>
    This technical document details the complete end-to-end systems architecture of the AEGIS Security Configuration Management (SCM) platform. It provides exhaustive component blueprints, a 16-table PostgreSQL relational data dictionary, mathematical drift entropy formulas, multi-format push remediation mechanics, and an objective 12-dimension capability comparison against commercial market solutions including ARCON SCM and open-source tooling.
  </div>

  <div class="cover-footer">
    <div>AEGIS SCM Project · Enterprise Engineering Division</div>
    <div>Confidential · For Internal Architectural Review &amp; Parity Attestation</div>
  </div>
</div>

<!-- Table of Contents Page -->
<div class="toc-page">
  <div class="toc-title">Table of Contents</div>
  <div class="toc-item level-2"><span>Executive Technical Summary</span><span>3</span></div>
  <div class="toc-item level-2"><span>1. End-to-End System Architecture</span><span>4</span></div>
  <div class="toc-item level-3"><span>1.1 Commercial ARCON SCM Architecture Blueprint</span><span>4</span></div>
  <div class="toc-item level-3"><span>1.2 AEGIS SCM Cloud-Native Architecture Blueprint</span><span>6</span></div>
  <div class="toc-item level-3"><span>1.3 Architectural Comparison &amp; Layer-by-Layer Mapping</span><span>8</span></div>
  <div class="toc-item level-2"><span>2. Data Architecture &amp; Relational Schema Design (16 Normalized Tables)</span><span>10</span></div>
  <div class="toc-item level-2"><span>3. Security, Cryptography &amp; Access Control Model (RBAC &amp; SoD)</span><span>12</span></div>
  <div class="toc-item level-2"><span>4. Scanning, Evaluation &amp; Remediation Engine (Tri-Format Playbooks)</span><span>14</span></div>
  <div class="toc-item level-2"><span>5. Continuous Configuration Drift &amp; Entropy Engine</span><span>16</span></div>
  <div class="toc-item level-2"><span>6. Regulatory Compliance Crosswalk Architecture (26 Framework Mappings)</span><span>18</span></div>
  <div class="toc-item level-2"><span>7. Modern Dual-Mode User Interface &amp; Design System</span><span>20</span></div>
  <div class="toc-item level-2"><span>8. Asynchronous PDF Reporting &amp; Event Streaming</span><span>21</span></div>
  <div class="toc-item level-2"><span>9. Comprehensive Application Functionality Comparison (12 Dimensions)</span><span>22</span></div>
  <div class="toc-item level-2"><span>10. Verification and Operational Commands</span><span>24</span></div>
  <div class="toc-item level-2"><span>Conclusion &amp; Strategic Roadmap</span><span>25</span></div>
</div>

<!-- Main Body -->
<div id="markdown-container"></div>

<script>
  const rawMarkdown = ${escapedMarkdown};

  // Configure marked
  const renderer = new marked.Renderer();
  
  // Custom code renderer for mermaid and styling
  const originalCodeRenderer = renderer.code.bind(renderer);
  renderer.code = function(code, language) {
    if (language === 'mermaid') {
      return '<div class="mermaid-diagram-container"><div class="mermaid">' + code + '</div></div>';
    }
    return originalCodeRenderer(code, language);
  };

  marked.setOptions({
    renderer: renderer,
    gfm: true,
    breaks: false
  });

  document.getElementById('markdown-container').innerHTML = marked.parse(rawMarkdown);

  // Initialize Mermaid
  mermaid.initialize({
    startOnLoad: false,
    theme: 'neutral',
    securityLevel: 'loose',
    fontFamily: 'Inter, sans-serif'
  });

  // Render all mermaid diagrams
  mermaid.run();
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
  'C:\\\\Program Files\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe',
  'C:\\\\Program Files (x86)\\\\Microsoft\\\\Edge\\\\Application\\\\msedge.exe'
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

const chromeCmd = `"${browserExe}" --headless=new --disable-gpu --run-all-compositor-stages-before-draw --virtual-time-budget=12000 --print-to-pdf="${PDF_FILE}" "${HTML_FILE}"`;

try {
  execSync(chromeCmd, { stdio: 'inherit', timeout: 60000 });
  
  if (fs.existsSync(PDF_FILE)) {
    const stats = fs.statSync(PDF_FILE);
    console.log(`Successfully generated PDF: ${PDF_FILE}`);
    console.log(`PDF File Size: ${(stats.size / 1024).toFixed(2)} KB (${stats.size} bytes)`);
  } else {
    console.error('PDF file was not created.');
    process.exit(1);
  }
} catch (err) {
  console.error('Error generating PDF:', err.message);
  process.exit(1);
}
