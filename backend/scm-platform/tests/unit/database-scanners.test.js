const assert = require('node:assert/strict');
const test = require('node:test');
const { evaluateControl, getPlugin } = require('../../packages/scanner-plugins');

test('database-mysql plugin evaluates CIS MySQL 8 controls with injected transport', async () => {
  const plugin = getPlugin('database-mysql');
  assert.ok(plugin);

  // Test local_infile disabled (pass)
  const passRes = await evaluateControl({
    asset: { hostname: 'mysql-prod-01', technology_type: 'mysql' },
    control: {
      control_code: 'CIS-MYSQL-LOCAL-INFILE-01',
      expected_value: { local_infile: 'OFF' },
      check_logic: { plugin: 'database-mysql', rule: 'mysql_local_infile_disabled' }
    },
    transport: {
      query: async () => ({ rows: [{ Value: 'OFF' }] })
    }
  });

  assert.equal(passRes.result, 'pass');
  assert.deepEqual(passRes.actual_value, { local_infile: 'OFF' });
  assert.equal(passRes.collection_method, 'database-mysql');

  // Test local_infile enabled (fail)
  const failRes = await evaluateControl({
    asset: { hostname: 'mysql-prod-02', technology_type: 'mysql' },
    control: {
      control_code: 'CIS-MYSQL-LOCAL-INFILE-01',
      expected_value: { local_infile: 'OFF' },
      check_logic: { plugin: 'database-mysql', rule: 'mysql_local_infile_disabled' }
    },
    transport: {
      query: async () => ({ rows: [{ Value: 'ON' }] })
    }
  });

  assert.equal(failRes.result, 'fail');
  assert.deepEqual(failRes.actual_value, { local_infile: 'ON' });
});

test('database-oracle plugin evaluates CIS Oracle 19c controls with injected transport', async () => {
  const plugin = getPlugin('database-oracle');
  assert.ok(plugin);

  // Test audit_trail enabled (pass)
  const passRes = await evaluateControl({
    asset: { hostname: 'oracle-prod-01', technology_type: 'oracle' },
    control: {
      control_code: 'CIS-ORACLE-AUDIT-01',
      expected_value: { audit_trail: 'DB' },
      check_logic: { plugin: 'database-oracle', rule: 'oracle_audit_trail_enabled' }
    },
    transport: {
      query: async () => ({ rows: [{ VALUE: 'DB' }] })
    }
  });

  assert.equal(passRes.result, 'pass');
  assert.deepEqual(passRes.actual_value, { audit_trail: 'DB' });
  assert.equal(passRes.collection_method, 'database-oracle');

  // Test audit_trail NONE (fail)
  const failRes = await evaluateControl({
    asset: { hostname: 'oracle-prod-02', technology_type: 'oracle' },
    control: {
      control_code: 'CIS-ORACLE-AUDIT-01',
      expected_value: { audit_trail: 'DB' },
      check_logic: { plugin: 'database-oracle', rule: 'oracle_audit_trail_enabled' }
    },
    transport: {
      query: async () => ({ rows: [{ VALUE: 'NONE' }] })
    }
  });

  assert.equal(failRes.result, 'fail');
  assert.deepEqual(failRes.actual_value, { audit_trail: 'NONE' });
});
