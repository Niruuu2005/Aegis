import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { calculateRiskScore, calculateSlaBreach, isSlaBreached } from '../src/services/riskScoringService.js';

describe('Risk Scoring & SLA Engine Tests', () => {
  test('Calculates maximum risk score 100.0 for Tier 0, Critical, Internet-facing asset', () => {
    const score = calculateRiskScore({
      assetCriticality: 'tier_0',
      controlSeverity: 'critical',
      exposureLevel: 'internet_facing'
    });
    assert.equal(score, 100.0);
  });

  test('Calculates correct weighted risk score for Tier 1, High, Internal Prod', () => {
    // 0.8 * 75 * 0.7 = 42.0
    const score = calculateRiskScore({
      assetCriticality: 'tier_1',
      controlSeverity: 'high',
      exposureLevel: 'internal_prod'
    });
    assert.equal(score, 42.0);
  });

  test('Clamps minimum risk score to 1.0 for very low impact findings', () => {
    // 0.2 * 15 * 0.2 = 0.6 -> clamped to 1.0
    const score = calculateRiskScore({
      assetCriticality: 'tier_3',
      controlSeverity: 'low',
      exposureLevel: 'isolated'
    });
    assert.equal(score, 1.0);
  });

  test('Calculates SLA breach deadlines per severity tier', () => {
    const baseTime = new Date('2026-10-01T00:00:00Z');

    const criticalSla = calculateSlaBreach('critical', baseTime);
    assert.equal(criticalSla.toISOString(), '2026-10-03T00:00:00.000Z'); // +48h

    const highSla = calculateSlaBreach('high', baseTime);
    assert.equal(highSla.toISOString(), '2026-10-08T00:00:00.000Z'); // +7d (168h)

    const mediumSla = calculateSlaBreach('medium', baseTime);
    assert.equal(mediumSla.toISOString(), '2026-10-31T00:00:00.000Z'); // +30d (720h)
  });

  test('Accurately detects whether an SLA deadline has breached', () => {
    const pastSla = new Date('2026-09-01T00:00:00Z');
    const futureSla = new Date('2026-12-01T00:00:00Z');
    const now = new Date('2026-10-01T00:00:00Z');

    assert.equal(isSlaBreached(pastSla, now), true);
    assert.equal(isSlaBreached(futureSla, now), false);
    assert.equal(isSlaBreached(null, now), false);
  });
});
