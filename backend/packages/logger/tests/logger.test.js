import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createLogger } from '../src/index.js';

describe('Logger Unit Tests', () => {
  test('createLogger instantiates with debug, info, warn, error methods', () => {
    const logger = createLogger('test-service');
    assert.equal(typeof logger.debug, 'function');
    assert.equal(typeof logger.info, 'function');
    assert.equal(typeof logger.warn, 'function');
    assert.equal(typeof logger.error, 'function');
  });

  test('logger outputs masked values for sensitive keys', () => {
    const logger = createLogger('test-service');
    // capture stdout
    const originalWrite = process.stdout.write;
    let output = '';
    process.stdout.write = (chunk) => {
      output += chunk;
      return true;
    };

    try {
      logger.info('Test sensitive masking', {
        password: 'SuperSecretPassword!',
        token: 'Bearer xyz',
        safeKey: 'NormalValue'
      });
      const parsed = JSON.parse(output.trim());
      assert.equal(parsed.password, '[REDACTED]');
      assert.equal(parsed.token, '[REDACTED]');
      assert.equal(parsed.safeKey, 'NormalValue');
      assert.equal(parsed.service, 'test-service');
    } finally {
      process.stdout.write = originalWrite;
    }
  });
});
