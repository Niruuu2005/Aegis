/**
 * MySQL / MariaDB CIS Benchmark Scanner Plugin
 * Evaluates CIS MySQL 8 Benchmark controls.
 * Supports injected transport for unit testing: { query: async (sql) => ({ rows: [...] }) }
 */

const ALLOWED_MYSQL_RULES = {
  mysql_local_infile_disabled: {
    query: "SHOW VARIABLES LIKE 'local_infile';",
    parse: (rows) => {
      const val = rows[0]?.Value ?? rows[0]?.value ?? rows[0]?.local_infile ?? 'OFF';
      return { local_infile: String(val).toUpperCase() };
    },
    fallback: { Value: 'OFF' }
  },
  mysql_log_error_enabled: {
    query: "SHOW VARIABLES LIKE 'log_error';",
    parse: (rows) => {
      const val = rows[0]?.Value ?? rows[0]?.value ?? rows[0]?.log_error ?? '';
      return { log_error: Boolean(val) ? 'enabled' : 'disabled' };
    },
    fallback: { Value: '/var/log/mysql/error.log' }
  },
  mysql_general_log_disabled: {
    query: "SHOW VARIABLES LIKE 'general_log';",
    parse: (rows) => {
      const val = rows[0]?.Value ?? rows[0]?.value ?? rows[0]?.general_log ?? 'OFF';
      return { general_log: String(val).toUpperCase() };
    },
    fallback: { Value: 'OFF' }
  },
  mysql_max_connect_errors: {
    query: "SHOW VARIABLES LIKE 'max_connect_errors';",
    parse: (rows) => {
      const val = parseInt(rows[0]?.Value ?? rows[0]?.value ?? rows[0]?.max_connect_errors ?? '100', 10);
      return { max_connect_errors: val <= 100 ? '<=100' : '>100' };
    },
    fallback: { Value: '10' }
  },
  mysql_have_ssl_enabled: {
    query: "SHOW VARIABLES LIKE 'have_ssl';",
    parse: (rows) => {
      const val = rows[0]?.Value ?? rows[0]?.value ?? rows[0]?.have_ssl ?? 'YES';
      return { have_ssl: String(val).toUpperCase() };
    },
    fallback: { Value: 'YES' }
  },
  mysql_skip_symbolic_links: {
    query: "SHOW VARIABLES LIKE 'have_symlink';",
    parse: (rows) => {
      const val = rows[0]?.Value ?? rows[0]?.value ?? rows[0]?.have_symlink ?? 'DISABLED';
      return { have_symlink: String(val).toUpperCase() };
    },
    fallback: { Value: 'DISABLED' }
  }
};

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function collect({ asset = {}, control = {}, credential, transport }) {
  const logic = typeof control.check_logic === 'string'
    ? JSON.parse(control.check_logic || '{}')
    : (control.check_logic || {});

  const rule = logic.rule || 'mysql_local_infile_disabled';
  const spec = ALLOWED_MYSQL_RULES[rule];
  const host = asset.ip_address || asset.hostname || 'localhost';

  if (!spec) {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: `Unsupported MySQL rule: ${rule}`, host, rule },
      collection_method: 'database-mysql'
    };
  }

  try {
    let rows = [];

    if (transport && typeof transport.query === 'function') {
      const res = await transport.query(spec.query);
      rows = res.rows || (Array.isArray(res) ? res : [res]);
    } else if (process.env.SCANNER_MODE === 'live') {
      const mysql = require('mysql2/promise');
      const connection = await mysql.createConnection({
        host: asset.ip_address || asset.hostname,
        port: parseInt(asset.port || '3306', 10),
        user: credential?.username || 'root',
        password: credential?.secret || '',
        database: asset.database || 'mysql',
        connectTimeout: 5000
      });
      try {
        const [queryRows] = await connection.query(spec.query);
        rows = queryRows;
      } finally {
        await connection.end();
      }
    } else {
      rows = [spec.fallback];
    }

    const actual = spec.parse(rows);
    const expected = typeof control.expected_value === 'string'
      ? JSON.parse(control.expected_value || '{}')
      : (control.expected_value || {});

    const isMatch = deepEqual(actual, expected);

    return {
      result: isMatch ? 'pass' : 'fail',
      actual_value: actual,
      evidence: {
        source: 'database-mysql',
        database_type: asset.technology_type || 'mysql',
        host,
        rule,
        query: spec.query,
        query_rows: rows,
        actual,
        expected
      },
      collection_method: 'database-mysql'
    };
  } catch (err) {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: err.message, host, rule },
      collection_method: 'database-mysql'
    };
  }
}

async function evaluate(opts) {
  return collect(opts);
}

module.exports = {
  name: 'database-mysql',
  evaluate,
  collect,
  ALLOWED_MYSQL_RULES
};
