const { Pool } = require('pg');
const { loadConfig } = require('./config');
const { createLogger } = require('./logger');

const config = loadConfig();
const logger = createLogger({ service: 'database' });

const pool = new Pool({
  connectionString: config.databaseUrl,
});

pool.on('error', (err, client) => {
  logger.error('Unexpected error on idle client', { error: err.message });
  process.exit(-1);
});

async function query(text, params) {
  const start = Date.now();
  try {
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    logger.debug('executed query', { text, duration, rows: res.rowCount });
    return res;
  } catch (err) {
    logger.error('query failed', { text, error: err.message });
    throw err;
  }
}

async function getClient() {
  const client = await pool.connect();
  const query = client.query;
  const release = client.release;

  const timeout = setTimeout(() => {
    logger.error('A client has been checked out for more than 5 seconds!');
    logger.error(`The last executed query on this client was: ${client.lastQuery}`);
  }, 5000);

  client.query = (...args) => {
    client.lastQuery = args;
    return query.apply(client, args);
  };

  client.release = () => {
    clearTimeout(timeout);
    client.query = query;
    client.release = release;
    return release.apply(client);
  };

  return client;
}

const readDatabaseUrl = process.env.DATABASE_READ_URL || config.databaseUrl;
const readPool = readDatabaseUrl !== config.databaseUrl
  ? new Pool({ connectionString: readDatabaseUrl })
  : pool;

if (readPool !== pool) {
  readPool.on('error', (err) => {
    logger.error('Unexpected error on idle read-replica client', { error: err.message });
  });
}

/**
 * Execute a read-only query against the PostgreSQL read replica (or primary if replica not configured)
 */
async function queryRead(text, params) {
  const start = Date.now();
  try {
    const res = await readPool.query(text, params);
    const duration = Date.now() - start;
    logger.debug('executed read query', { text, duration, rows: res.rowCount });
    return res;
  } catch (err) {
    logger.error('read query failed', { text, error: err.message });
    throw err;
  }
}

module.exports = {
  pool,
  readPool,
  query,
  queryRead,
  getClient,
};
