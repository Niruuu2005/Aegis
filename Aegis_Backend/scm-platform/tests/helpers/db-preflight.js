/**
 * One-shot Postgres readiness check for DB-backed tests.
 * Surfaces 28P01 / connection errors once instead of cascading per-test failures.
 */
const { Client } = require('pg');

const DEFAULT_URL = 'postgres://scm:scm@localhost:5432/scm';

let readyPromise;

function databaseUrl() {
  return process.env.DATABASE_URL || DEFAULT_URL;
}

function redactUrl(url) {
  try {
    const u = new URL(url);
    if (u.password) u.password = '***';
    return u.toString();
  } catch {
    return '(invalid DATABASE_URL)';
  }
}

function hintForError(err, url) {
  const redacted = redactUrl(url);
  if (err && err.code === '28P01') {
    return [
      `Postgres auth failed for ${redacted} (28P01).`,
      'Another container may own :5432 with a different password.',
      'Fix: copy .env.example → .env and set DATABASE_URL to port 5433',
      '(Compose/scm-p0-pg: postgres://scm:scm@localhost:5433/scm), then restart tests.'
    ].join(' ');
  }
  if (err && (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND')) {
    return [
      `Cannot reach Postgres at ${redacted}.`,
      'Start SCM Postgres (Compose postgres on host :5433, or scm-p0-pg) and retry.'
    ].join(' ');
  }
  return `Database preflight failed for ${redacted}: ${err && err.message ? err.message : err}`;
}

async function assertDbReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      const url = databaseUrl();
      const client = new Client({ connectionString: url });
      try {
        await client.connect();
        await client.query('SELECT 1');
      } catch (err) {
        const message = hintForError(err, url);
        const wrapped = new Error(message);
        wrapped.cause = err;
        throw wrapped;
      } finally {
        await client.end().catch(() => {});
      }
    })();
  }
  return readyPromise;
}

module.exports = { assertDbReady, databaseUrl };
