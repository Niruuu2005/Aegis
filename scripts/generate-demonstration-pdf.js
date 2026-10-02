/**
 * AEGIS SCM — Operational Verification & Live Demonstration Results PDF Generator
 */

const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(REPO_ROOT, 'docs');
const MD_FILE = path.join(DOCS_DIR, 'live_demonstration_results.md');
const HTML_FILE = path.join(DOCS_DIR, 'live_demonstration_results.html');
const PDF_FILE = path.join(DOCS_DIR, 'live_demonstration_results.pdf');
const DOWNLOADS_PDF = 'C:\\Users\\npati\\Downloads\\AEGIS_SCM_Live_Demonstration_Results.pdf';

console.log('========================================================================');
console.log('AEGIS SCM Live Demonstration Results — Enterprise PDF Generator');
console.log('========================================================================');

if (!fs.existsSync(MD_FILE)) {
  console.error(`Source markdown file not found: ${MD_FILE}`);
  process.exit(1);
}

const markdown = fs.readFileSync(MD_FILE, 'utf-8');
const marked = require(path.join(__dirname, 'vendor', 'marked.min.js'));

const htmlContent = marked.parse(markdown);

const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>AEGIS SCM: Operational Verification & Step-by-Step Live Demonstration Report</title>
<style>
  @page {
    size: A4;
    margin: 20mm 15mm 20mm 15mm;
    @top-right {
      content: "AEGIS SCM Verification Record";
      font-size: 8pt;
      color: #64748b;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    @bottom-right {
      content: "Page " counter(page) " of " counter(pages);
      font-size: 8pt;
      color: #64748b;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
  }

  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 9.5pt;
    line-height: 1.5;
    color: #1e293b;
    background: #ffffff;
    margin: 0;
    padding: 0;
  }

  h1 {
    font-size: 20pt;
    color: #0f172a;
    border-bottom: 2px solid #0284c7;
    padding-bottom: 8px;
    margin-top: 0;
    margin-bottom: 12px;
  }

  h2 {
    font-size: 14pt;
    color: #0f172a;
    border-bottom: 1px solid #cbd5e1;
    padding-bottom: 6px;
    margin-top: 24px;
    margin-bottom: 10px;
  }

  h3 {
    font-size: 11.5pt;
    color: #0369a1;
    margin-top: 16px;
    margin-bottom: 8px;
  }

  h4 {
    font-size: 10pt;
    color: #334155;
    margin-top: 12px;
    margin-bottom: 6px;
  }

  p {
    margin-top: 0;
    margin-bottom: 8px;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin: 12px 0 16px 0;
    font-size: 8.5pt;
    page-break-inside: avoid;
  }

  th {
    background-color: #0f172a;
    color: #ffffff;
    font-weight: 600;
    text-align: left;
    padding: 8px 10px;
    border: 1px solid #334155;
  }

  td {
    padding: 6px 10px;
    border: 1px solid #cbd5e1;
    vertical-align: top;
  }

  tr:nth-child(even) td {
    background-color: #f8fafc;
  }

  pre {
    background-color: #090d16;
    color: #38bdf8;
    padding: 10px 14px;
    border-radius: 4px;
    font-family: "JetBrains Mono", Consolas, "Courier New", monospace;
    font-size: 7.5pt;
    line-height: 1.4;
    overflow-x: auto;
    border: 1px solid #1e293b;
    margin: 8px 0 12px 0;
    page-break-inside: avoid;
    white-space: pre-wrap;
    word-break: break-all;
  }

  code {
    font-family: "JetBrains Mono", Consolas, "Courier New", monospace;
    font-size: 8.5pt;
    background-color: #f1f5f9;
    color: #0f172a;
    padding: 2px 4px;
    border-radius: 3px;
  }

  pre code {
    background-color: transparent;
    color: inherit;
    padding: 0;
  }

  blockquote {
    border-left: 3px solid #0284c7;
    margin: 8px 0 12px 0;
    padding: 6px 12px;
    background-color: #f0f9ff;
    color: #0369a1;
    font-size: 9pt;
  }

  strong {
    color: #0f172a;
  }

  hr {
    border: 0;
    height: 1px;
    background: #cbd5e1;
    margin: 20px 0;
  }

  .badge-pass {
    background-color: #dcfce7;
    color: #15803d;
    padding: 2px 6px;
    border-radius: 3px;
    font-weight: bold;
    font-size: 8pt;
  }
</style>
</head>
<body>
${htmlContent}
</body>
</html>`;

fs.writeFileSync(HTML_FILE, fullHtml, 'utf-8');
console.log(`Generated HTML: ${HTML_FILE}`);

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const cmd = `"${chromePath}" --headless=new --disable-gpu --print-to-pdf="${PDF_FILE}" --no-pdf-header-footer "${HTML_FILE}"`;

try {
  execSync(cmd, { stdio: 'inherit' });
  console.log(`Generated PDF: ${PDF_FILE}`);
  
  if (fs.existsSync(PDF_FILE)) {
    fs.copyFileSync(PDF_FILE, DOWNLOADS_PDF);
    console.log(`Copied to Downloads: ${DOWNLOADS_PDF}`);
  }
} catch (err) {
  console.error('PDF generation error:', err.message);
}
