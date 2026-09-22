const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const dgram = require('node:dgram');
const { toCef, emit } = require('../../packages/integrations/siem');

test('SIEM - toCef formats valid Common Event Format string', () => {
  const event = {
    event_type: 'drift.detected',
    severity: 'critical',
    asset_id: '12345678-1234-1234-1234-123456789abc',
    hostname: 'rhel-prod-01',
    scan_job_id: 'job-999',
    path: '/etc/ssh/sshd_config',
    actor: 'admin@corp.internal',
    reopened_findings_count: 2
  };

  const cef = toCef(event);
  assert.ok(cef.startsWith('CEF:0|Aegis|AegisSCM|1.0|drift.detected|rhel-prod-01|10|'));
  assert.ok(cef.includes('src=12345678-1234-1234-1234-123456789abc'));
  assert.ok(cef.includes('shost=rhel-prod-01'));
  assert.ok(cef.includes('cs1=job-999'));
  assert.ok(cef.includes('cs1Label=ScanJobId'));
  assert.ok(cef.includes('cs2=/etc/ssh/sshd_config'));
  assert.ok(cef.includes('act=admin@corp.internal'));
  assert.ok(cef.includes('cnt=2'));
});

test('SIEM - toCef maps severities to standard CEF 1-10 integer scale', () => {
  assert.ok(toCef({ severity: 'critical' }).includes('|10|'));
  assert.ok(toCef({ severity: 'high' }).includes('|8|'));
  assert.ok(toCef({ severity: 'medium' }).includes('|5|'));
  assert.ok(toCef({ severity: 'low' }).includes('|3|'));
  assert.ok(toCef({ severity: 'info' }).includes('|1|'));
  assert.ok(toCef({ severity: 'unknown' }).includes('|5|'));
});

test('SIEM - emit writes JSONL file and handles UDP syslog channel gracefully', async () => {
  // Set up temporary UDP listener to simulate Syslog daemon
  const server = dgram.createSocket('udp4');
  let receivedCef = null;

  await new Promise((resolve) => server.bind(0, '127.0.0.1', resolve));
  const port = server.address().port;

  server.on('message', (msg) => {
    receivedCef = msg.toString('utf8');
  });

  process.env.SIEM_SYSLOG_HOST = '127.0.0.1';
  process.env.SIEM_SYSLOG_PORT = String(port);

  try {
    const res = await emit({
      event_type: 'policy.violation',
      severity: 'high',
      hostname: 'srv-db-01',
      asset_id: 'db-asset-1'
    });

    assert.ok(res.file);
    assert.ok(fs.existsSync(res.file));

    // Allow UDP packet round-trip
    await new Promise((r) => setTimeout(r, 50));
    assert.ok(receivedCef);
    assert.ok(receivedCef.includes('CEF:0|Aegis|AegisSCM|1.0|policy.violation|srv-db-01|8|'));
  } finally {
    server.close();
    delete process.env.SIEM_SYSLOG_HOST;
    delete process.env.SIEM_SYSLOG_PORT;
  }
});
