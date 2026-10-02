import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { RegoEvaluator } from '../src/rego/regoEvaluator.js';

describe('Domain 3.13: Open Policy Agent (OPA) / Rego Evaluation Engine', () => {
  test('handles empty or invalid Rego policy gracefully', () => {
    const res = RegoEvaluator.evaluate('', { output: 'test' });
    assert.equal(res.compliant, false);
    assert.equal(res.rulesEvaluated, 0);
    assert.ok(res.violations.length > 0);
  });

  test('evaluates equality assertion: input.output == "PermitRootLogin no"', () => {
    const rego = `
      package aegis.compliance
      default compliant = false
      compliant { input.output == "PermitRootLogin no" }
    `;

    const passRes = RegoEvaluator.evaluate(rego, { output: 'PermitRootLogin no' });
    assert.equal(passRes.compliant, true);
    assert.equal(passRes.package, 'aegis.compliance');
    assert.equal(passRes.violations.length, 0);

    const failRes = RegoEvaluator.evaluate(rego, { output: 'PermitRootLogin yes' });
    assert.equal(failRes.compliant, false);
    assert.ok(failRes.violations.length > 0);
  });

  test('evaluates string contains assertion: contains(input.output, "aes256-gcm")', () => {
    const rego = `
      package aegis.disa
      default compliant = false
      compliant { contains(input.output, "aes256-gcm@openssh.com") }
    `;

    const passRes = RegoEvaluator.evaluate(rego, { output: 'Ciphers chacha20-poly1305@openssh.com,aes256-gcm@openssh.com' });
    assert.equal(passRes.compliant, true);

    const failRes = RegoEvaluator.evaluate(rego, { output: 'Ciphers 3des-cbc' });
    assert.equal(failRes.compliant, false);
  });

  test('evaluates numeric threshold comparison: >= 15', () => {
    const rego = `
      package aegis.stig
      default compliant = false
      compliant { input.output >= 15 }
    `;

    const passRes = RegoEvaluator.evaluate(rego, { output: 'PASS_MIN_LEN 16' });
    assert.equal(passRes.compliant, true);

    const failRes = RegoEvaluator.evaluate(rego, { output: 'PASS_MIN_LEN 8' });
    assert.equal(failRes.compliant, false);
  });

  test('evaluates regex pattern matching', () => {
    const rego = `
      package aegis.compliance
      default compliant = false
      compliant { regex.match("^Protocol\\\\s+2$", input.output) }
    `;

    const passRes = RegoEvaluator.evaluate(rego, { output: 'Protocol 2' });
    assert.equal(passRes.compliant, true);

    const failRes = RegoEvaluator.evaluate(rego, { output: 'Protocol 1' });
    assert.equal(failRes.compliant, false);
  });

  test('evaluates violation / deny rules correctly', () => {
    const rego = `
      package aegis.security
      default compliant = true
      violation { contains(input.output, "NOPASSWD: ALL") }
    `;

    const passRes = RegoEvaluator.evaluate(rego, { output: 'user ALL=(ALL) ALL' });
    assert.equal(passRes.compliant, true);

    const failRes = RegoEvaluator.evaluate(rego, { output: 'admin ALL=(ALL) NOPASSWD: ALL' });
    assert.equal(failRes.compliant, false);
    assert.ok(failRes.violations.length > 0);
  });
});
