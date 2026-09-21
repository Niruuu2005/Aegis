const assert = require('node:assert/strict');
const test = require('node:test');
const { evaluateFinding, calculateRiskScore, slaDueAt } = require('../../packages/risk-engine');
const { evaluateControl } = require('../../packages/scanner-plugins');
const { hashEvidence, maskSecrets, encryptSecret, decryptSecret } = require('../../apps/api-server/src/crypto');

process.env.CREDENTIAL_KEY = process.env.CREDENTIAL_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

test('risk-engine scores severity x criticality', () => {
  assert.equal(calculateRiskScore('critical', 'critical'), 10);
  assert.equal(calculateRiskScore('high', 'medium'), 7.5);
  assert.equal(calculateRiskScore('medium', 'low'), 3.75);
  const finding = evaluateFinding({ severity: 'high' }, { criticality: 'high' });
  assert.equal(finding.risk_score, 9.38);
  assert.ok(finding.risk_explanation.formula);
});

test('slaDueAt advances by severity', () => {
  const from = new Date('2026-01-01T00:00:00.000Z');
  const due = new Date(slaDueAt('critical', from));
  assert.equal(due.toISOString(), '2026-01-08T00:00:00.000Z');
});

test('fixture-linux plugin passes and fails deterministically', async () => {
  const control = {
    check_logic: { plugin: 'fixture-linux', rule: 'ssh_permit_root_login', fixture_key: 'hostname' },
    expected_value: { PermitRootLogin: 'no' }
  };
  const pass = await evaluateControl({ asset: { hostname: 'linux-good-01' }, control });
  const fail = await evaluateControl({ asset: { hostname: 'linux-bad-01' }, control });
  assert.equal(pass.result, 'pass');
  assert.equal(fail.result, 'fail');
});

test('crypto encrypt/decrypt and evidence hash', () => {
  const enc = encryptSecret('s3cret');
  assert.equal(decryptSecret(enc), 's3cret');
  assert.notEqual(enc, 's3cret');
  const hash = hashEvidence({ a: 1, b: 2 });
  assert.equal(hash.length, 64);
  assert.deepEqual(maskSecrets({ password: 'x', nested: { token: 'y' }, ok: 1 }), {
    password: '***',
    nested: { token: '***' },
    ok: 1
  });
});
