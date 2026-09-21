const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const PDFDocument = require('pdfkit');

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    `postgres://${process.env.DB_USER || 'scm'}:${process.env.DB_PASSWORD || 'scm'}@${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'scm'}`
});

const POLL_INTERVAL_MS = Number(process.env.REPORT_POLL_MS || 3000);
const REPORT_STORE_PATH = process.env.REPORT_STORE_PATH || './data/reports';

function ensureStoreDir() {
  fs.mkdirSync(REPORT_STORE_PATH, { recursive: true });
}

function csvEscape(value) {
  const str = value == null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function rowsToCsv(headers, rows) {
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h])).join(','));
  }
  return `${lines.join('\n')}\n`;
}

async function fetchFindingsRows(client, filters = {}) {
  const values = [];
  const clauses = [];
  let i = 1;

  if (filters.severity) {
    clauses.push(`f.severity = $${i++}`);
    values.push(filters.severity);
  }
  if (filters.status) {
    clauses.push(`f.status = $${i++}`);
    values.push(filters.status);
  }
  if (filters.asset_id) {
    clauses.push(`f.asset_id = $${i++}`);
    values.push(filters.asset_id);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const res = await client.query(
    `SELECT
       a.hostname,
       c.title AS control_title,
       c.control_code,
       f.severity,
       f.status,
       f.risk_score
     FROM findings f
     JOIN assets a ON a.id = f.asset_id
     JOIN controls c ON c.id = f.control_id
     ${where}
     ORDER BY f.risk_score DESC, a.hostname ASC`,
    values
  );
  return res.rows.map((r) => ({
    hostname: r.hostname,
    control_title: r.control_title,
    control_code: r.control_code,
    severity: r.severity,
    status: r.status,
    risk_score: r.risk_score
  }));
}

async function fetchExceptionRows(client, filters = {}) {
  const values = [];
  const clauses = [];
  let i = 1;

  if (filters.status) {
    clauses.push(`er.status = $${i++}`);
    values.push(filters.status);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const res = await client.query(
    `SELECT
       er.id AS exception_id,
       er.status AS exception_status,
       er.valid_until,
       er.reason,
       a.hostname,
       c.title AS control_title,
       c.control_code,
       f.severity,
       f.status AS finding_status,
       f.risk_score
     FROM exception_requests er
     JOIN findings f ON f.id = er.finding_id
     JOIN assets a ON a.id = f.asset_id
     JOIN controls c ON c.id = f.control_id
     ${where}
     ORDER BY er.valid_until ASC, a.hostname ASC`,
    values
  );
  return res.rows.map((r) => ({
    exception_id: r.exception_id,
    exception_status: r.exception_status,
    valid_until: r.valid_until ? new Date(r.valid_until).toISOString() : '',
    reason: r.reason,
    hostname: r.hostname,
    control_title: r.control_title,
    control_code: r.control_code,
    severity: r.severity,
    status: r.finding_status,
    risk_score: r.risk_score
  }));
}

async function loadReportRows(client, report) {
  const filters =
    report.filter_snapshot && typeof report.filter_snapshot === 'object'
      ? report.filter_snapshot
      : {};

  if (report.type === 'exception') {
    return {
      title: 'Exception Report',
      headers: [
        'exception_id',
        'exception_status',
        'valid_until',
        'reason',
        'hostname',
        'control_title',
        'control_code',
        'severity',
        'status',
        'risk_score'
      ],
      rows: await fetchExceptionRows(client, filters)
    };
  }

  // compliance (default) and other finding-oriented types
  return {
    title: `${String(report.type || 'compliance').replace(/^./, (c) => c.toUpperCase())} Report`,
    headers: ['hostname', 'control_title', 'control_code', 'severity', 'status', 'risk_score'],
    rows: await fetchFindingsRows(client, filters)
  };
}

function writeCsvFile(filePath, headers, rows) {
  fs.writeFileSync(filePath, rowsToCsv(headers, rows), 'utf8');
}

function writePdfFile(filePath, { title, reportId, type, headers, rows }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'LETTER' });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    doc.fontSize(16).text(title, { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(10).text(`Report ID: ${reportId}`);
    doc.text(`Type: ${type}`);
    doc.text(`Generated: ${new Date().toISOString()}`);
    doc.text(`Rows: ${rows.length}`);
    doc.moveDown();

    if (rows.length === 0) {
      doc.text('No records matched this report.');
    } else {
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        const line = headers.map((h) => `${h}=${row[h] ?? ''}`).join(' | ');
        doc.fontSize(8).text(`${i + 1}. ${line}`, { width: 500 });
        doc.moveDown(0.25);
        if (doc.y > 720) {
          doc.addPage();
        }
      }
    }

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
    doc.on('error', reject);
  });
}

async function writeJsonFile(filePath, payload) {
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

async function generateReportFile(client, report) {
  ensureStoreDir();
  const { title, headers, rows } = await loadReportRows(client, report);
  const relativeName = `${report.type}_${report.id}.${report.format}`;
  const absolutePath = path.join(REPORT_STORE_PATH, relativeName);

  if (report.format === 'csv') {
    writeCsvFile(absolutePath, headers, rows);
  } else if (report.format === 'pdf') {
    await writePdfFile(absolutePath, {
      title,
      reportId: report.id,
      type: report.type,
      headers,
      rows
    });
  } else if (report.format === 'json') {
    await writeJsonFile(absolutePath, { title, type: report.type, headers, rows });
  } else {
    throw new Error(`unsupported report format: ${report.format}`);
  }

  return relativeName;
}

async function markFailed(dbPool, reportId, err) {
  try {
    await dbPool.query(
      `UPDATE reports
       SET status = 'failed', updated_at = now()
       WHERE id = $1`,
      [reportId]
    );
  } catch (updateErr) {
    console.error(`[ReportWorker] Failed to mark report ${reportId} as failed:`, updateErr.message);
  }
  console.error(`[ReportWorker] Report ${reportId} failed:`, err.message || err);
}

async function processNextReport(dbPool = pool) {
  const client = await dbPool.connect();
  let reportId = null;

  try {
    await client.query('BEGIN');

    const res = await client.query(`
      SELECT id, type, format, filter_snapshot
      FROM reports
      WHERE status = 'queued'
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    `);

    if (res.rows.length === 0) {
      await client.query('COMMIT');
      return false;
    }

    const report = res.rows[0];
    reportId = report.id;
    console.log(`[ReportWorker] Claimed report job ${report.id} of type ${report.type} (${report.format})`);

    await client.query(
      `UPDATE reports
       SET status = 'processing', updated_at = now()
       WHERE id = $1`,
      [report.id]
    );
    await client.query('COMMIT');

    const fileLocation = await generateReportFile(client, report);

    await client.query('BEGIN');
    await client.query(
      `UPDATE reports
       SET status = 'completed',
           file_location = $1,
           generated_at = now(),
           updated_at = now()
       WHERE id = $2`,
      [fileLocation, report.id]
    );
    await client.query('COMMIT');

    console.log(`[ReportWorker] Completed report ${report.id}. File: ${fileLocation}`);
    return true;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback errors when connection already aborted
    }
    if (reportId) {
      await markFailed(dbPool, reportId, err);
    } else {
      console.error('[ReportWorker] Error processing report:', err);
    }
    return false;
  } finally {
    client.release();
  }
}

async function processDueReportSchedules(dbPool = pool) {
  const { nextRunAfter } = require('../api-server/src/cron');
  const client = await dbPool.connect();
  try {
    await client.query('BEGIN');
    // next_run_at may be null on old rows — treat as due
    const res = await client.query(`
      SELECT * FROM report_schedules
      WHERE enabled = true AND (next_run_at IS NULL OR next_run_at <= now())
      ORDER BY next_run_at ASC NULLS FIRST
      FOR UPDATE SKIP LOCKED
      LIMIT 5
    `);

    for (const schedule of res.rows) {
      let nextRunIso;
      try {
        nextRunIso = nextRunAfter(schedule.cron_expression, new Date()).toISOString();
      } catch (err) {
        console.error(`[ReportWorker] invalid cron on report schedule ${schedule.id}:`, err.message);
        await client.query(
          `UPDATE report_schedules SET enabled = false, updated_at = now() WHERE id = $1`,
          [schedule.id]
        );
        continue;
      }

      const reportId = require('node:crypto').randomUUID();
      await client.query(
        `INSERT INTO reports (id, type, format, generated_by, status, filter_snapshot)
         VALUES ($1, $2, $3, $4, 'queued', $5)`,
        [
          reportId,
          schedule.report_type,
          schedule.format,
          schedule.created_by,
          JSON.stringify(schedule.filters || {})
        ]
      );

      const recipients = Array.isArray(schedule.recipients)
        ? schedule.recipients
        : (typeof schedule.recipients === 'string' ? JSON.parse(schedule.recipients) : []);
      for (const recipient of recipients) {
        await client.query(
          `INSERT INTO notification_events (event_type, recipient, subject, body, metadata)
           VALUES ('report.scheduled', $1, $2, $3, $4)`,
          [
            recipient,
            `Scheduled ${schedule.report_type} report`,
            `Report ${reportId} queued for delivery (${schedule.format}).`,
            JSON.stringify({ report_id: reportId, schedule_id: schedule.id })
          ]
        );
      }

      await client.query(
        `UPDATE report_schedules SET last_run_at = now(), next_run_at = $1, updated_at = now() WHERE id = $2`,
        [nextRunIso, schedule.id]
      );
    }
    await client.query('COMMIT');
    return res.rows.length;
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[ReportWorker] schedule error:', err.message);
    return 0;
  } finally {
    client.release();
  }
}

async function loop() {
  ensureStoreDir();
  console.log(`[ReportWorker] Report worker started. store=${path.resolve(REPORT_STORE_PATH)}`);
  const { upsertWorkerHeartbeat } = require('../api-server/src/worker-heartbeat');
  while (true) {
    try {
      await upsertWorkerHeartbeat(pool, process.env.WORKER_ID || 'report-worker', 'report');
    } catch (_) { /* ignore */ }
    const processed = await processNextReport();
    await processDueReportSchedules();
    if (!processed) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  }
}

process.on('SIGINT', async () => {
  console.log('Shutting down gracefully...');
  await pool.end();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('Shutting down gracefully...');
  await pool.end();
  process.exit(0);
});

if (require.main === module) {
  loop();
}

module.exports = {
  processNextReport,
  processDueReportSchedules,
  generateReportFile,
  pool,
  REPORT_STORE_PATH
};
