const net = require('node:net');

const DEFAULT_SMTP_HOST = process.env.SMTP_HOST || 'localhost';
const DEFAULT_SMTP_PORT = Number(process.env.SMTP_PORT || 1025);
const DEFAULT_SMTP_FROM = process.env.SMTP_FROM || 'aegis@local.dev';

function readSmtpLine(socket) {
  return new Promise((resolve, reject) => {
    let buffer = '';

    function onData(chunk) {
      buffer += chunk.toString('utf8');
      const idx = buffer.indexOf('\r\n');
      if (idx === -1) {
        return;
      }
      const line = buffer.slice(0, idx);
      socket.off('data', onData);
      socket.off('error', onError);
      resolve(line);
    }

    function onError(err) {
      socket.off('data', onData);
      socket.off('error', onError);
      reject(err);
    }

    socket.on('data', onData);
    socket.on('error', onError);
  });
}

async function expectCode(socket, expectedPrefix) {
  const line = await readSmtpLine(socket);
  if (!line.startsWith(String(expectedPrefix))) {
    throw new Error(`SMTP unexpected response: ${line}`);
  }
  return line;
}

function writeLine(socket, line) {
  socket.write(`${line}\r\n`);
}

/**
 * Minimal SMTP client (EHLO + MAIL/RCPT/DATA) for MailHog / local SMTP.
 * Zero dependencies — uses node:net only.
 */
function sendMail({
  to,
  subject,
  body,
  from = DEFAULT_SMTP_FROM,
  host = DEFAULT_SMTP_HOST,
  port = DEFAULT_SMTP_PORT
} = {}) {
  if (!to) {
    return Promise.reject(new Error('sendMail requires to'));
  }
  if (subject == null || subject === '') {
    return Promise.reject(new Error('sendMail requires subject'));
  }

  const textBody = body == null ? '' : String(body);

  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let settled = false;

    function fail(err) {
      if (settled) return;
      settled = true;
      socket.destroy();
      reject(err instanceof Error ? err : new Error(String(err)));
    }

    function succeed(result) {
      if (settled) return;
      settled = true;
      resolve(result);
    }

    socket.setEncoding('utf8');
    socket.setTimeout(15000);

    socket.on('timeout', () => fail(new Error('SMTP connection timed out')));
    socket.on('error', fail);

    (async () => {
      await expectCode(socket, '220');
      writeLine(socket, 'EHLO aegis');

      let ehloDone = false;
      while (!ehloDone) {
        const line = await readSmtpLine(socket);
        if (!/^\d{3}[ -]/.test(line)) {
          throw new Error(`SMTP unexpected EHLO response: ${line}`);
        }
        if (line[3] === ' ') {
          ehloDone = true;
        }
      }

      writeLine(socket, `MAIL FROM:<${from}>`);
      await expectCode(socket, '250');

      writeLine(socket, `RCPT TO:<${to}>`);
      await expectCode(socket, '250');

      writeLine(socket, 'DATA');
      await expectCode(socket, '354');

      const headers = [
        `From: ${from}`,
        `To: ${to}`,
        `Subject: ${subject}`,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=utf-8',
        'Content-Transfer-Encoding: 8bit',
        ''
      ].join('\r\n');

      const escapedBody = textBody.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
      socket.write(`${headers}${escapedBody}\r\n.\r\n`);
      await expectCode(socket, '250');

      writeLine(socket, 'QUIT');
      try {
        await expectCode(socket, '221');
      } catch {
        // Some servers close without 221
      }
      socket.end();
      succeed({ to, subject, from });
    })().catch(fail);
  });
}

function resolvePool(storeOrPool) {
  if (!storeOrPool) {
    throw new Error('processNotificationQueue requires a pool or store');
  }
  if (typeof storeOrPool.connect === 'function' && typeof storeOrPool.query === 'function') {
    return storeOrPool;
  }
  if (storeOrPool.pool && typeof storeOrPool.pool.connect === 'function') {
    return storeOrPool.pool;
  }
  if (typeof storeOrPool.query === 'function') {
    return storeOrPool;
  }
  throw new Error('Unsupported store/pool for notifications');
}

/**
 * Drain pending notification_events and send via SMTP.
 * Marks rows sent or failed.
 */
async function processNotificationQueue(storeOrPool, { limit = 20 } = {}) {
  const pool = resolvePool(storeOrPool);
  const canConnect = typeof pool.connect === 'function';
  const client = canConnect ? await pool.connect() : pool;

  let sent = 0;
  let failed = 0;
  let rows = [];

  try {
    if (canConnect) {
      await client.query('BEGIN');
    }

    const res = await client.query(
      `
      SELECT id, event_type, recipient, subject, body, attempts
      FROM notification_events
      WHERE status = 'pending'
      ORDER BY created_at ASC
      ${canConnect ? 'FOR UPDATE SKIP LOCKED' : ''}
      LIMIT $1
      `,
      [limit]
    );
    rows = res.rows;

    for (const row of rows) {
      try {
        await sendMail({
          to: row.recipient,
          subject: row.subject,
          body: row.body
        });
        await client.query(
          `UPDATE notification_events
           SET status = 'sent',
               sent_at = now(),
               attempts = attempts + 1,
               last_error = NULL
           WHERE id = $1`,
          [row.id]
        );
        sent += 1;
      } catch (err) {
        await client.query(
          `UPDATE notification_events
           SET status = 'failed',
               attempts = attempts + 1,
               last_error = $2
           WHERE id = $1`,
          [row.id, String(err.message || err).slice(0, 1000)]
        );
        failed += 1;
      }
    }

    if (canConnect) {
      await client.query('COMMIT');
    }
  } catch (err) {
    if (canConnect) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // ignore
      }
    }
    throw err;
  } finally {
    if (canConnect && client.release) {
      client.release();
    }
  }

  return { processed: rows.length, sent, failed };
}

/** Alias accepting store or db pool. */
async function sendPendingNotifications(storeOrDb, options) {
  return processNotificationQueue(storeOrDb, options);
}

module.exports = {
  sendMail,
  processNotificationQueue,
  sendPendingNotifications
};
