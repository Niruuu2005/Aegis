import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLogger } from '@aegis/logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const logger = createLogger('remediation-service:db');

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL || 'postgres://scm:scm@localhost:5433/remediation_db';

export const pool = new Pool({
  connectionString,
  max: parseInt(process.env.DB_POOL_MAX || '10', 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});

pool.on('error', (err) => {
  logger.error('Unexpected database client error in remediation_db pool', { error: err.message });
});

export async function query(text, params) {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  logger.debug('Executed query', { text, duration, rows: res.rowCount });
  return res;
}

export async function checkHealth() {
  try {
    const res = await pool.query('SELECT 1 as healthy');
    return res.rows[0]?.healthy === 1;
  } catch (err) {
    logger.warn('Remediation database health check failed', { error: err.message });
    return false;
  }
}

export async function runMigrations() {
  logger.info('Running database migrations for remediation_db...');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const migrationsDir = path.join(__dirname, 'migrations');
    if (fs.existsSync(migrationsDir)) {
      const files = fs.readdirSync(migrationsDir)
        .filter(f => f.endsWith('.sql'))
        .sort();

      for (const file of files) {
        const { rows } = await client.query('SELECT version FROM schema_migrations WHERE version = $1', [file]);
        if (rows.length === 0) {
          logger.info(`Applying migration: ${file}`);
          const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
          await client.query(sql);
          await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
          logger.info(`Successfully applied migration: ${file}`);
        } else {
          logger.debug(`Migration already applied: ${file}`);
        }
      }
    }

    await client.query('COMMIT');
    logger.info('All remediation_db migrations applied successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('Failed to run remediation_db migrations', { error: err.message });
    throw err;
  } finally {
    client.release();
  }
}
