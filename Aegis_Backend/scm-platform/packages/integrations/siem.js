/**
 * Lab SIEM forwarder — append JSONL to data/siem/ and optional webhook.
 */
const fs = require('node:fs');
const path = require('node:path');

function siemDir() {
  return process.env.SIEM_STORE_PATH || path.resolve(__dirname, '../../data/siem');
}

async function emit(event) {
  const dir = siemDir();
  fs.mkdirSync(dir, { recursive: true });
  const day = new Date().toISOString().slice(0, 10);
  const file = path.join(dir, `events-${day}.jsonl`);
  const line = JSON.stringify({
    ...event,
    emitted_at: new Date().toISOString()
  });
  fs.appendFileSync(file, `${line}\n`, 'utf8');

  const webhook = process.env.SIEM_WEBHOOK_URL;
  if (webhook) {
    try {
      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: line
      });
    } catch (err) {
      // Lab: file write is source of truth; webhook best-effort
      return { file, webhookError: err.message };
    }
  }
  return { file };
}

module.exports = {
  emit,
  siemDir
};
