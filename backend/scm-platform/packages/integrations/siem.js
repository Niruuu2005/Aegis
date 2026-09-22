/**
 * Aegis SCM — Enterprise SIEM Forwarder
 * Channels:
 *   1. JSONL file  (always active — source of truth for lab/audit retention)
 *   2. Splunk HEC  (active when SPLUNK_HEC_URL + SPLUNK_HEC_TOKEN set)
 *   3. CEF UDP Syslog (active when SIEM_SYSLOG_HOST + SIEM_SYSLOG_PORT set)
 *      Compatible with: QRadar, ArcSight, IBM SIEM, Microsoft Sentinel
 *   4. Generic Webhook (active when SIEM_WEBHOOK_URL set)
 */
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const http = require('node:http');
const dgram = require('node:dgram');

// CEF Severity mapping (1-10 scale)
const SEVERITY_MAP = { critical: 10, high: 8, medium: 5, low: 3, info: 1 };
const VENDOR = 'Aegis';
const PRODUCT = 'AegisSCM';
const VERSION = '1.0';

function siemDir() {
  return process.env.SIEM_STORE_PATH || path.resolve(__dirname, '../../data/siem');
}

/** Format event as ArcSight CEF (Common Event Format) string */
function toCef(event) {
  const sev = SEVERITY_MAP[event.severity] || 5;
  const sig = String(event.event_type || 'aegis.event').replace(/\|/g, '\\|');
  const name = String(event.hostname || event.asset_id || 'unknown').replace(/\|/g, '\\|');
  const ext = Object.entries({
    src: event.asset_id,
    shost: event.hostname,
    msg: event.event_type,
    cs1: event.scan_job_id,
    cs1Label: 'ScanJobId',
    cs2: event.path,
    cs2Label: 'FilePath',
    act: event.actor,
    cnt: event.reopened_findings_count
  })
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${k}=${String(v).replace(/=/g, '\\=').replace(/\n/g, ' ')}`)
    .join(' ');
  return `CEF:0|${VENDOR}|${PRODUCT}|${VERSION}|${sig}|${name}|${sev}|${ext}`;
}

/** Write JSONL file (always active) */
function writeFile(event) {
  const dir = siemDir();
  fs.mkdirSync(dir, { recursive: true });
  const day = new Date().toISOString().slice(0, 10);
  const file = path.join(dir, `events-${day}.jsonl`);
  fs.appendFileSync(file, JSON.stringify({ ...event, emitted_at: new Date().toISOString() }) + '\n', 'utf8');
  return file;
}

/** Send to Splunk HEC */
async function sendSplunk(event) {
  const url = process.env.SPLUNK_HEC_URL;
  const token = process.env.SPLUNK_HEC_TOKEN;
  if (!url || !token) return null;
  const body = JSON.stringify({ event, sourcetype: 'aegis:scm', index: process.env.SPLUNK_INDEX || 'main' });
  return new Promise((resolve) => {
    try {
      const parsed = new URL(url);
      const client = parsed.protocol === 'https:' ? https : http;
      const req = client.request(parsed, {
        method: 'POST',
        headers: {
          'Authorization': `Splunk ${token}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: 5000
      }, (res) => {
        res.resume();
        resolve({ channel: 'splunk', status: res.statusCode });
      });
      req.on('error', (err) => resolve({ channel: 'splunk', error: err.message }));
      req.on('timeout', () => { req.destroy(); resolve({ channel: 'splunk', error: 'timeout' }); });
      req.write(body);
      req.end();
    } catch (err) {
      resolve({ channel: 'splunk', error: err.message });
    }
  });
}

/** Send to QRadar / ArcSight via UDP Syslog CEF */
function sendSyslogCef(event) {
  const host = process.env.SIEM_SYSLOG_HOST;
  const port = parseInt(process.env.SIEM_SYSLOG_PORT || '514', 10);
  if (!host) return null;
  return new Promise((resolve) => {
    try {
      const cef = toCef(event);
      const msg = Buffer.from(`<14>${new Date().toUTCString()} aegis-scm ${cef}`);
      const sock = dgram.createSocket('udp4');
      sock.send(msg, 0, msg.length, port, host, (err) => {
        sock.close();
        resolve(err ? { channel: 'syslog-cef', error: err.message } : { channel: 'syslog-cef', sent: msg.length });
      });
    } catch (err) {
      resolve({ channel: 'syslog-cef', error: err.message });
    }
  });
}

/** Send to Generic Webhook if configured */
async function sendWebhook(event) {
  const webhook = process.env.SIEM_WEBHOOK_URL;
  if (!webhook) return null;
  try {
    const res = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...event, emitted_at: new Date().toISOString() }),
      signal: AbortSignal.timeout(5000)
    });
    return { channel: 'webhook', status: res.status };
  } catch (err) {
    return { channel: 'webhook', error: err.message };
  }
}

/** Primary emit function — fires all configured channels */
async function emit(event) {
  const file = writeFile(event);
  const tasks = [
    sendSplunk(event),
    sendSyslogCef(event),
    sendWebhook(event)
  ].filter(Boolean);

  const results = await Promise.allSettled(tasks);
  const channels = results.map(r => r.status === 'fulfilled' ? r.value : { error: r.reason?.message });
  return { file, channels: channels.filter(Boolean) };
}

module.exports = {
  emit,
  siemDir,
  toCef,
  sendSplunk,
  sendSyslogCef,
  sendWebhook
};
