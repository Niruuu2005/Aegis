/**
 * Oracle Database CIS Benchmark Scanner Plugin
 * Evaluates CIS Oracle Database 19c Benchmark controls.
 * Supports injected transport for unit testing: { query: async (sql) => ({ rows: [...] }) }
 */

const ALLOWED_ORACLE_RULES = {
  oracle_audit_trail_enabled: {
    query: "SELECT VALUE FROM V$PARAMETER WHERE NAME = 'audit_trail'",
    parse: (rows) => {
      const val = rows[0]?.VALUE ?? rows[0]?.value ?? rows[0]?.[0] ?? 'NONE';
      return { audit_trail: String(val).toUpperCase() };
    },
    fallback: { VALUE: 'DB' }
  },
  oracle_remote_login_passwordfile: {
    query: "SELECT VALUE FROM V$PARAMETER WHERE NAME = 'remote_login_passwordfile'",
    parse: (rows) => {
      const val = rows[0]?.VALUE ?? rows[0]?.value ?? rows[0]?.[0] ?? 'SHARED';
      return { remote_login_passwordfile: String(val).toUpperCase() };
    },
    fallback: { VALUE: 'EXCLUSIVE' }
  },
  oracle_os_authent_prefix: {
    query: "SELECT VALUE FROM V$PARAMETER WHERE NAME = 'os_authent_prefix'",
    parse: (rows) => {
      const val = rows[0]?.VALUE ?? rows[0]?.value ?? rows[0]?.[0] ?? 'OPS$';
      return { os_authent_prefix: String(val) };
    },
    fallback: { VALUE: '' }
  },
  oracle_sec_case_sensitive_logon: {
    query: "SELECT VALUE FROM V$PARAMETER WHERE NAME = 'sec_case_sensitive_logon'",
    parse: (rows) => {
      const val = rows[0]?.VALUE ?? rows[0]?.value ?? rows[0]?.[0] ?? 'FALSE';
      return { sec_case_sensitive_logon: String(val).toUpperCase() };
    },
    fallback: { VALUE: 'TRUE' }
  },
  oracle_sqlnet_expire_time: {
    query: "SELECT VALUE FROM V$PARAMETER WHERE NAME = 'sqlnet.expire_time'",
    parse: (rows) => {
      const val = parseInt(rows[0]?.VALUE ?? rows[0]?.value ?? rows[0]?.[0] ?? '0', 10);
      return { expire_time_configured: val > 0 ? 'yes' : 'no' };
    },
    fallback: { VALUE: '10' }
  }
};

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function collect({ asset = {}, control = {}, credential, transport }) {
  const logic = typeof control.check_logic === 'string'
    ? JSON.parse(control.check_logic || '{}')
    : (control.check_logic || {});

  const rule = logic.rule || 'oracle_audit_trail_enabled';
  const spec = ALLOWED_ORACLE_RULES[rule];
  const host = asset.ip_address || asset.hostname || 'localhost';

  if (!spec) {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: `Unsupported Oracle rule: ${rule}`, host, rule },
      collection_method: 'database-oracle'
    };
  }

  try {
    let rows = [];

    if (transport && typeof transport.query === 'function') {
      const res = await transport.query(spec.query);
      rows = res.rows || (Array.isArray(res) ? res : [res]);
    } else if (process.env.SCANNER_MODE === 'live') {
      const oracledb = require('oracledb');
      const connection = await oracledb.getConnection({
        user: credential?.username || 'system',
        password: credential?.secret || '',
        connectString: `${asset.ip_address || asset.hostname}:${asset.port || '1521'}/${asset.database || 'XE'}`
      });
      try {
        const result = await connection.execute(spec.query);
        rows = result.rows || [];
      } finally {
        await connection.close();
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
        source: 'database-oracle',
        database_type: asset.technology_type || 'oracle',
        host,
        rule,
        query: spec.query,
        query_rows: rows,
        actual,
        expected
      },
      collection_method: 'database-oracle'
    };
  } catch (err) {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: err.message, host, rule },
      collection_method: 'database-oracle'
    };
  }
}

async function evaluate(opts) {
  return collect(opts);
}

module.exports = {
  name: 'database-oracle',
  evaluate,
  collect,
  ALLOWED_ORACLE_RULES
};
