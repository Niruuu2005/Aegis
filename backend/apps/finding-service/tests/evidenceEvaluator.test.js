import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateEvidence } from '../src/services/evidenceEvaluatorService.js';
import { AssertionOperator } from '@aegis/contracts';

describe('Evidence Evaluator Tests', () => {
  test('Evaluates EQUALS operator correctly for matching and non-matching values', () => {
    const control = {
      id: 'CIS-1.1',
      assertion: { operator: AssertionOperator.EQUALS, expected_value: '0' }
    };

    const passResult = evaluateEvidence(control, { rawOutput: '0\n', exitCode: 0 });
    assert.equal(passResult.status, 'PASS');

    const failResult = evaluateEvidence(control, { rawOutput: '1', exitCode: 0 });
    assert.equal(failResult.status, 'FAIL');
  });

  test('Evaluates REGEX_MATCH operator against multiline outputs', () => {
    const control = {
      id: 'CIS-5.2',
      assertion: { operator: AssertionOperator.REGEX_MATCH, expected_value: '^PermitRootLogin\\s+no' }
    };

    const passResult = evaluateEvidence(control, { rawOutput: 'PermitRootLogin no', exitCode: 0 });
    assert.equal(passResult.status, 'PASS');

    const failResult = evaluateEvidence(control, { rawOutput: 'PermitRootLogin yes', exitCode: 0 });
    assert.equal(failResult.status, 'FAIL');
  });

  test('Evaluates NUMERIC_GTE and NUMERIC_LTE comparison operators', () => {
    const controlGte = {
      id: 'CIS-PASS-MAX',
      assertion: { operator: AssertionOperator.NUMERIC_GTE, expected_value: '14' }
    };
    assert.equal(evaluateEvidence(controlGte, { rawOutput: '14', exitCode: 0 }).status, 'PASS');
    assert.equal(evaluateEvidence(controlGte, { rawOutput: '10', exitCode: 0 }).status, 'FAIL');

    const controlLte = {
      id: 'CIS-PASS-DAYS',
      assertion: { operator: AssertionOperator.NUMERIC_LTE, expected_value: '90' }
    };
    assert.equal(evaluateEvidence(controlLte, { rawOutput: '60', exitCode: 0 }).status, 'PASS');
    assert.equal(evaluateEvidence(controlLte, { rawOutput: '120', exitCode: 0 }).status, 'FAIL');
  });

  test('Evaluates IN_LIST operator against comma-separated allowed values', () => {
    const control = {
      id: 'SEC-TLS-VERSIONS',
      assertion: { operator: AssertionOperator.IN_LIST, expected_value: 'TLSv1.2, TLSv1.3' }
    };
    assert.equal(evaluateEvidence(control, { rawOutput: 'TLSv1.3', exitCode: 0 }).status, 'PASS');
    assert.equal(evaluateEvidence(control, { rawOutput: 'TLSv1.0', exitCode: 0 }).status, 'FAIL');
  });

  test('Returns ERROR status when collector exit code is non-zero', () => {
    const control = {
      id: 'CIS-FAIL-CMD',
      assertion: { operator: AssertionOperator.EQUALS, expected_value: '0' }
    };
    const errorResult = evaluateEvidence(control, { rawOutput: 'Command not found', exitCode: 127 });
    assert.equal(errorResult.status, 'ERROR');
  });
});
