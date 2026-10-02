import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStateHash,
  calculateDriftRate,
  calculateWeeklyVelocity,
  diffConfigurations
} from '../src/services/driftService.js';

describe('Configuration Drift Engine Tests', () => {
  test('Generates deterministic SHA-256 state hashes regardless of property ordering', () => {
    const stateA = { sshd_permit_root: 'no', tls_version: '1.3', password_max_days: 90 };
    const stateB = { password_max_days: 90, tls_version: '1.3', sshd_permit_root: 'no' };

    const hashA = computeStateHash(stateA);
    const hashB = computeStateHash(stateB);

    assert.equal(hashA, hashB);
    assert.equal(hashA.length, 64);
  });

  test('Calculates system drift rate percentage correctly', () => {
    // 25 drifted out of 100 monitored = 25.0%
    const rate1 = calculateDriftRate(25, 100);
    assert.equal(rate1, 25.0);

    // 1 drifted out of 3 monitored = 33.33%
    const rate2 = calculateDriftRate(1, 3);
    assert.equal(rate2, 33.33);

    // 0 monitored assets = 0.0%
    const rateZero = calculateDriftRate(0, 0);
    assert.equal(rateZero, 0.0);
  });

  test('Calculates weekly drift velocity based on elapsed days', () => {
    // Drift increased from 10% to 15% over 7 days = +5.0% / week
    const velocity = calculateWeeklyVelocity({ rateT1: 10.0, rateT2: 15.0, elapsedDays: 7 });
    assert.equal(velocity, 5.0);

    // Drift decreased from 20% to 10% over 14 days = -5.0% / week
    const velocityDec = calculateWeeklyVelocity({ rateT1: 20.0, rateT2: 10.0, elapsedDays: 14 });
    assert.equal(velocityDec, -5.0);
  });

  test('Produces granular property-level diff between golden baseline and current snapshot', () => {
    const golden = {
      permit_root_login: 'no',
      password_min_len: 14,
      deprecated_setting: 'old'
    };

    const current = {
      permit_root_login: 'yes', // DRIFTED
      password_min_len: 14,     // MATCH
      new_untracked_param: 'on' // ADDED
      // deprecated_setting is REMOVED
    };

    const diffs = diffConfigurations(golden, current);
    assert.equal(diffs.length, 4);

    const drifted = diffs.find(d => d.key === 'permit_root_login');
    assert.equal(drifted.status, 'DRIFTED');
    assert.equal(drifted.baselineValue, 'no');
    assert.equal(drifted.currentValue, 'yes');

    const matched = diffs.find(d => d.key === 'password_min_len');
    assert.equal(matched.status, 'MATCH');

    const added = diffs.find(d => d.key === 'new_untracked_param');
    assert.equal(added.status, 'ADDED');

    const removed = diffs.find(d => d.key === 'deprecated_setting');
    assert.equal(removed.status, 'REMOVED');
  });
});
