/**
 * Generate company briefing PDF from docs/09-project-status-briefing.md content.
 * Usage: node scripts/generate-status-pdf.js
 */
const fs = require('node:fs');
const path = require('node:path');
const PDFDocument = require('pdfkit');

const OUT = path.resolve(__dirname, '../docs/Aegis-SCM-Project-Status-Briefing.pdf');

const doc = new PDFDocument({
  size: 'A4',
  margins: { top: 56, bottom: 56, left: 56, right: 56 },
  info: {
    Title: 'Aegis SCM — Project Status Briefing',
    Author: 'Aegis SCM Project',
    Subject: 'Company progress briefing — 11 September 2026'
  }
});

const stream = fs.createWriteStream(OUT);
doc.pipe(stream);

const PAGE_WIDTH = doc.page.width - doc.page.margins.left - doc.page.margins.right;
let pageNum = 0;
let drawingFooter = false;

function footer() {
  if (drawingFooter) return;
  drawingFooter = true;
  try {
    const bottom = doc.page.height - 36;
    doc.save();
    doc.fontSize(8).fillColor('#64748b');
    doc.text('Aegis SCM — Internal company progress briefing · Confidential', doc.page.margins.left, bottom, {
      width: PAGE_WIDTH - 48,
      align: 'left',
      lineBreak: false,
      ellipsis: true
    });
    doc.text(String(pageNum), doc.page.margins.left, bottom, {
      width: PAGE_WIDTH,
      align: 'right',
      lineBreak: false
    });
    doc.restore();
  } finally {
    drawingFooter = false;
  }
}

doc.on('pageAdded', () => {
  if (drawingFooter) return;
  pageNum += 1;
  footer();
  doc.x = doc.page.margins.left;
  doc.y = doc.page.margins.top;
});
pageNum = 1;
footer();
doc.x = doc.page.margins.left;
doc.y = doc.page.margins.top + 8;

function ensureSpace(h = 48) {
  if (doc.y + h > doc.page.height - doc.page.margins.bottom - 24) {
    doc.addPage();
  }
}

function h1(text) {
  ensureSpace(40);
  doc.moveDown(0.3);
  doc.font('Helvetica-Bold').fontSize(18).fillColor('#0f172a').text(text, { width: PAGE_WIDTH });
  doc.moveDown(0.4);
}

function h2(text) {
  ensureSpace(36);
  doc.moveDown(0.35);
  doc.font('Helvetica-Bold').fontSize(13).fillColor('#0f172a').text(text, { width: PAGE_WIDTH });
  doc.moveDown(0.25);
}

function h3(text) {
  ensureSpace(28);
  doc.moveDown(0.25);
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#1e293b').text(text, { width: PAGE_WIDTH });
  doc.moveDown(0.15);
}

function para(text) {
  ensureSpace(32);
  doc.font('Helvetica').fontSize(10).fillColor('#334155').text(text, {
    width: PAGE_WIDTH,
    align: 'left',
    lineGap: 2
  });
  doc.moveDown(0.35);
}

function bullet(text) {
  ensureSpace(24);
  doc.font('Helvetica').fontSize(10).fillColor('#334155').text(`•  ${text}`, {
    width: PAGE_WIDTH,
    indent: 0,
    lineGap: 1
  });
  doc.moveDown(0.15);
}

function callout(text) {
  ensureSpace(50);
  const y = doc.y;
  doc.roundedRect(doc.page.margins.left, y, PAGE_WIDTH, 1, 0).stroke('#cbd5e1');
  doc.moveDown(0.4);
  doc.font('Helvetica-Oblique').fontSize(10).fillColor('#0f766e').text(text, { width: PAGE_WIDTH, lineGap: 2 });
  doc.moveDown(0.4);
}

function table(headers, rows, colWeights) {
  ensureSpace(30 + rows.length * 18);
  const cols = headers.length;
  const weights = colWeights || headers.map(() => 1);
  const totalW = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => (PAGE_WIDTH * w) / totalW);
  const startX = doc.page.margins.left;
  let y = doc.y;

  function drawRow(cells, bold, bg) {
    const pad = 5;
    const fonts = cells.map((_, i) => (bold || (i === 0 && !bold) ? null : null));
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5);
    const heights = cells.map((c, i) => doc.heightOfString(String(c), { width: widths[i] - pad * 2 }));
    const rowH = Math.max(16, ...heights) + pad * 2;

    if (y + rowH > doc.page.height - doc.page.margins.bottom - 28) {
      doc.addPage();
      y = doc.page.margins.top;
    }

    if (bg) {
      doc.save().rect(startX, y, PAGE_WIDTH, rowH).fill(bg).restore();
    }
    doc.save().strokeColor('#e2e8f0').lineWidth(0.5)
      .moveTo(startX, y + rowH).lineTo(startX + PAGE_WIDTH, y + rowH).stroke().restore();

    let x = startX;
    cells.forEach((cell, i) => {
      doc.font(bold || i === 0 && headers.length ? (bold ? 'Helvetica-Bold' : 'Helvetica') : 'Helvetica')
        .fontSize(8.5)
        .fillColor('#1e293b')
        .text(String(cell), x + pad, y + pad, { width: widths[i] - pad * 2, lineGap: 1 });
      x += widths[i];
    });
    y += rowH;
    doc.y = y;
  }

  drawRow(headers, true, '#f1f5f9');
  rows.forEach((r, idx) => drawRow(r, false, idx % 2 === 0 ? '#ffffff' : '#f8fafc'));
  doc.moveDown(0.5);
}

// --- Cover / header ---
doc.font('Helvetica-Bold').fontSize(22).fillColor('#0f172a').text('Aegis SCM', { width: PAGE_WIDTH });
doc.font('Helvetica-Bold').fontSize(14).fillColor('#0f766e').text('Project Status Briefing', { width: PAGE_WIDTH });
doc.moveDown(0.4);
doc.font('Helvetica').fontSize(10).fillColor('#64748b')
  .text('Company progress briefing for leadership, product, engineering, and security stakeholders', {
    width: PAGE_WIDTH
  });
doc.moveDown(0.5);

table(
  ['Field', 'Value'],
  [
    ['Product', 'Aegis — Security Configuration & Compliance Platform'],
    ['Document type', 'Company progress briefing'],
    ['Version', '0.1.0 (P0 fixture MVP + P1 enterprise lab)'],
    ['Status date', '11 September 2026'],
    ['Overall status', 'Lab-complete / demo-ready — not yet enterprise production-complete']
  ],
  [1.2, 3.8]
);

callout(
  'Overall: Lab-complete and demo-ready. Not enterprise production-complete. Treat as validated foundation / UAT vehicle until P2 closes.'
);

// --- 1 ---
h1('1. Executive summary');
para(
  'Aegis is an internal Security Configuration Management (SCM) platform. It checks enterprise systems against approved security baselines, records evidence-backed findings, manages risk exceptions, and produces compliance reports.'
);
para(
  'Progress in one line: The end-to-end compliance workflow is built, runnable, and test-proven in a lab environment. Real-world vendor integrations (Entra, Vault, ServiceNow, Splunk, etc.), UI polish to enterprise standard, and formal production assurance remain future scope.'
);

table(
  ['Milestone', 'Status'],
  [
    ['P0 — Fixture MVP (core compliance loop)', 'Complete'],
    ['P1 — Enterprise lab adapters (live scan shape, ACL, SSO/MFA lab, integrations, hardening)', 'Complete (lab-grade)'],
    ['P2 — Production vendors, scale, pen-test, enterprise UI', 'Not started / planned']
  ],
  [3, 2]
);

para(
  'Recommendation: Treat the current build as a validated product foundation and demo/UAT vehicle. Do not market or deploy it as a finished enterprise production platform until P2 items are closed.'
);

// --- 2 ---
h1('2. What is it?');
h3('2.1 Purpose');
para('Aegis answers: “Are our servers configured the way security policy requires — and can we prove it?”');
para(
  'It is not a replacement for vulnerability scanning, antivirus/EDR, SIEM, or privileged access management. Its value is configuration compliance, drift detection, exception governance, and audit evidence.'
);

h3('2.2 Primary users');
table(
  ['Role', 'Responsibility'],
  [
    ['Security Administrator', 'Policies, scans, global posture'],
    ['Asset Owner', 'Owned assets, remediation, exception requests'],
    ['Risk Approver', 'Approve/reject exceptions (segregation of duties)'],
    ['Auditor', 'Read-only evidence, reports, audit history']
  ],
  [1.6, 3.4]
);

h3('2.3 Core product loop');
para(
  'Asset inventory → Policy & controls (published, immutable) → Scan (fixture or live SSH/WinRM) → Evidence + findings (risk scored) → Exception workflow (request → approve → expire) → Reports & durable audit trail.'
);

// --- 3 ---
h1('3. How does it work?');
h3('3.1 Architecture (simplified)');
table(
  ['Layer', 'Components'],
  [
    ['User interface', 'React web app — login, dashboard, assets, policies, scans, findings, exceptions, reports, audit'],
    ['API', 'Node.js API — auth, RBAC, object ACL, business rules'],
    ['Data', 'PostgreSQL — assets, policies, jobs, findings, exceptions, audit, reports'],
    ['Workers', 'Scanner, report, integration workers poll Postgres job queues'],
    ['Plugins', 'Fixture (demo), SSH Linux, WinRM Windows'],
    ['Lab adapters', 'Vault file, lab OIDC/MFA, CMDB CSV, SIEM JSONL, stub tickets']
  ],
  [1.4, 3.6]
);

h3('3.2 Technical flow (user → server check)');
bullet('User authenticates in the UI (local JWT; optional lab SSO / MFA).');
bullet('User creates a scan (assets + published policy). API checks permissions and queues jobs in Postgres.');
bullet('Scanner worker claims a job, resolves credentials (lab vault today), connects via SSH or WinRM.');
bullet('Plugin runs read-only configuration checks, collects evidence, compares to expected policy values.');
bullet('Failures become findings with risk scores; owners remediate or request exceptions.');
bullet('Report worker produces compliance output; audit events remain queryable.');
doc.moveDown(0.3);
para(
  'Default Compose/CI mode uses fixture scanning. Live SSH is available via an optional Compose profile; WinRM requires an external Windows host.'
);

h3('3.3 How to run (lab)');
bullet('Full stack: docker compose -f deployments/docker/compose.yaml up --build');
bullet('Automated proof: npm test (~58 pass / 2 live-gated skipped) and npm run demo:loop');
bullet('UI http://localhost · API http://localhost:8080');

// --- 4 ---
h1('4. What is working today?');
h3('4.1 Confirmed working (P0 + P1 lab)');
table(
  ['Capability', 'Notes'],
  [
    ['Asset & asset-group management', 'Create/list/update; ownership model'],
    ['Policy lifecycle', 'Draft → publish; published versions immutable'],
    ['Fixture scan loop', 'Demo/CI proven end-to-end'],
    ['Live SSH scanning', 'Optional Compose lab-linux profile'],
    ['Live WinRM plugin', 'Implemented; external Windows host required'],
    ['Findings + risk scoring', 'Severity × asset criticality'],
    ['Exceptions', 'Request, approve/reject, SoD, expiry, revoke'],
    ['Object-level ACL', 'Owners scoped on assets/scans/exception lists'],
    ['Auth', 'Local login, RBAC, lab SSO + TOTP MFA'],
    ['CMDB / SIEM / tickets', 'Lab adapters only — not real vendors'],
    ['Scheduled reports', 'Queue + file + notification (MailHog in lab)'],
    ['Ops basics', 'Rate limits, metrics/heartbeats, backup scripts'],
    ['Quality gates', 'CI, unit/integration tests, demo-loop'],
    ['Web UI', 'Usable for lab demo of the full workflow']
  ],
  [2, 3]
);

h3('4.2 Honest limitations');
table(
  ['Topic', 'Reality'],
  [
    ['Production IdP / Vault / ITSM / SIEM', 'Lab mocks only'],
    ['Cold Compose dual-host SSH+WinRM', 'Not claimed — WinRM external-only'],
    ['UI polish', 'Lab-usable, not enterprise UX-complete'],
    ['Scale', 'Not validated for 10k+ assets / multi-region'],
    ['Formal assurance', 'No pen-test / DR drill / UAT sign-off yet']
  ],
  [2, 3]
);

h3('4.3 Progress snapshot');
table(
  ['Area', 'Progress'],
  [
    ['Core compliance workflow', '~100% of agreed P0 lab scope'],
    ['Enterprise lab packaging (P1)', '~Complete at lab grade'],
    ['Enterprise production readiness (P2)', 'Early / not started'],
    ['Company-facing demo readiness', 'Yes'],
    ['Customer production readiness', 'No']
  ],
  [2.4, 2.6]
);

// --- 5 ---
h1('5. Future scope (P2 and beyond)');
h3('5.1 Must-have before production pilot');
bullet('Identity: Microsoft Entra ID / Okta + enterprise MFA / Conditional Access');
bullet('Secrets: HashiCorp Vault or Azure Key Vault');
bullet('Scanning: Broader CIS packs; hardened WinRM; proven Linux + Windows fleets');
bullet('Integrations: ServiceNow/CMDB; Jira/ServiceNow tickets; Sentinel/Splunk');
bullet('Evidence store: Object storage + retention policy');
bullet('Ops: Multi-instance rate limits, alerting, backup/DR drill, security review');
bullet('UI: Production console quality (pagination, deep links, a11y, role-homed dashboards)');

h3('5.2 Should-have for GA');
bullet('Performance for large asset inventories');
bullet('Playwright (or equivalent) browser E2E');
bullet('Formal UAT sign-off and runbook handover');
bullet('Stronger Windows onboarding automation for customers');

h3('5.3 Explicitly out of current scope');
bullet('Replacing vulnerability management / EDR / full SIEM platforms');
bullet('Automatic remediating of host configs (detect & govern, not auto-harden)');
bullet('Claiming vendor parity without validation against official vendor documentation');

// --- 6 ---
h1('6. Risks & asks for the company');
table(
  ['Risk', 'Mitigation / ask'],
  [
    ['“Lab-complete” mistaken for production-ready', 'Use this briefing; require P2 gate before prod'],
    ['UI expectations exceed current polish', 'Fund a dedicated UI/UX rebuild sprint'],
    ['Live Windows proof needs lab hardware', 'Provide Windows lab host or accept external WinRM'],
    ['Integration vendors undecided', 'Product to lock ServiceNow/Jira/SIEM shortlist for P2']
  ],
  [2.2, 2.8]
);

// --- 7 ---
h1('7. Suggested next decisions');
bullet('Accept current build as P0+P1 lab milestone complete.');
bullet('Authorize a P2 roadmap with named vendors and a pilot date.');
bullet('Fund UI/UX productionization in parallel with connector work.');
bullet('Schedule a live demo for leadership (Compose fixture + optional live SSH).');

// --- 8 ---
h1('8. References (internal)');
table(
  ['Document', 'Location'],
  [
    ['Product README', 'scm-platform/README.md'],
    ['Deployment readiness', 'scm-platform/docs/08-deployment-readiness.md'],
    ['P2 backlog', 'scm-platform/docs/improvements_needed.md'],
    ['This briefing (Markdown)', 'scm-platform/docs/09-project-status-briefing.md'],
    ['API contract', 'scm-platform/docs/api/openapi.yaml']
  ],
  [2, 3]
);

// --- 9 ---
h1('9. Bottom line');
para(
  'Aegis SCM works today as a lab-proven compliance platform: the business workflow from asset to report is real, automated tests pass, and the stack can be demonstrated to the company.'
);
para(
  'It is not finished as an enterprise production product until real identity, secrets, integrations, scale, assurance, and UI maturity land in P2.'
);
doc.moveDown(0.5);
doc.font('Helvetica-Oblique').fontSize(9).fillColor('#64748b')
  .text('Prepared for internal company progress reporting. Not a customer-facing datasheet.', {
    width: PAGE_WIDTH
  });

doc.end();

stream.on('finish', () => {
  console.log(`Wrote ${OUT}`);
});
