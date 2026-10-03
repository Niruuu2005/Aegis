/**
 * Deterministic Evidence Evaluator Service
 * Evaluates benchmark assertions against collected target configuration envelopes
 */

import { AssertionOperator } from '@aegis/contracts';

/**
 * Evaluates a single control assertion against collector evidence
 * @param {Object} control
 * @param {Object} control.assertion - { operator, expected_value }
 * @param {Object} evidence - { exitCode, rawOutput, parsedState }
 * @returns {Object} { status: 'PASS'|'FAIL'|'ERROR', actualValue, expectedValue, message }
 */
export function evaluateEvidence(control, evidence) {
  if (!evidence) {
    return {
      status: 'ERROR',
      actualValue: null,
      expectedValue: control?.assertion?.expected_value,
      message: 'No evidence envelope provided for evaluation'
    };
  }

  if (evidence.exitCode !== undefined && evidence.exitCode !== 0) {
    return {
      status: 'ERROR',
      actualValue: evidence.rawOutput || evidence.error,
      expectedValue: control?.assertion?.expected_value,
      message: `Collector execution exited with code ${evidence.exitCode}`
    };
  }

  const assertion = control.assertion || {};
  const operator = (assertion.operator || 'equals').toLowerCase();
  const expected = assertion.expected_value !== undefined ? String(assertion.expected_value).trim() : '';

  // Extract actual value from parsedState or fallback to rawOutput
  let actualRaw = '';
  if (evidence.parsedState && typeof evidence.parsedState === 'object') {
    // If control specifies parameter key or target property
    const paramKey = control.parameter_key || control.key;
    if (paramKey && evidence.parsedState[paramKey] !== undefined) {
      actualRaw = evidence.parsedState[paramKey];
    } else if (Object.keys(evidence.parsedState).length === 1) {
      actualRaw = Object.values(evidence.parsedState)[0];
    } else {
      actualRaw = evidence.rawOutput || JSON.stringify(evidence.parsedState);
    }
  } else {
    actualRaw = evidence.rawOutput || evidence.stdout || '';
  }

  const actual = String(actualRaw).trim();
  let passed = false;

  switch (operator) {
    case AssertionOperator.EQUALS:
    case 'equals':
      passed = actual.toLowerCase() === expected.toLowerCase();
      break;

    case AssertionOperator.NOT_EQUALS:
    case 'not_equals':
      passed = actual.toLowerCase() !== expected.toLowerCase();
      break;

    case AssertionOperator.CONTAINS:
    case 'contains':
      passed = actual.toLowerCase().includes(expected.toLowerCase());
      break;

    case AssertionOperator.REGEX_MATCH:
    case 'regex_match':
      try {
        const regex = new RegExp(expected, 'i');
        passed = regex.test(actual);
      } catch (err) {
        return {
          status: 'ERROR',
          actualValue: actual,
          expectedValue: expected,
          message: `Invalid regex pattern: ${err.message}`
        };
      }
      break;

    case AssertionOperator.NUMERIC_GTE:
    case 'numeric_gte': {
      const actualNum = parseFloat(actual);
      const expectedNum = parseFloat(expected);
      passed = !isNaN(actualNum) && !isNaN(expectedNum) && actualNum >= expectedNum;
      break;
    }

    case AssertionOperator.NUMERIC_LTE:
    case 'numeric_lte': {
      const actualNum = parseFloat(actual);
      const expectedNum = parseFloat(expected);
      passed = !isNaN(actualNum) && !isNaN(expectedNum) && actualNum <= expectedNum;
      break;
    }

    case AssertionOperator.IN_LIST:
    case 'in_list': {
      const allowed = expected.split(',').map(s => s.trim().toLowerCase());
      passed = allowed.includes(actual.toLowerCase());
      break;
    }

    default:
      passed = actual.toLowerCase() === expected.toLowerCase();
      break;
  }

  return {
    status: passed ? 'PASS' : 'FAIL',
    actualValue: actual,
    expectedValue: expected,
    message: passed ? 'Evidence matches baseline expectation' : `Observed value '${actual}' violates expected '${expected}'`
  };
}
