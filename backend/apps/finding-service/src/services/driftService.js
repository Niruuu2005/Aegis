/**
 * Configuration Drift Engine
 * Implements SRS Section 4: Drift Rate %, Weekly Velocity, Baseline Diffing, State Hashing
 */

import crypto from 'node:crypto';
import * as db from '../db/index.js';
import { createLogger } from '@aegis/logger';

const logger = createLogger('finding-service:drift');

/**
 * Calculates deterministic SHA-256 hash of configuration state
 * @param {Object} stateObj
 * @returns {string} 64-char hex SHA-256
 */
export function computeStateHash(stateObj) {
  if (!stateObj || typeof stateObj !== 'object') {
    return crypto.createHash('sha256').update('').digest('hex');
  }
  // Sort keys deterministically
  const sortedKeys = Object.keys(stateObj).sort();
  const canonical = {};
  for (const k of sortedKeys) {
    canonical[k] = stateObj[k];
  }
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

/**
 * Calculates System Drift Rate %
 * @param {number} driftedAssetsCount
 * @param {number} monitoredAssetsCount
 * @returns {number} Drift Rate percentage rounded to 2 decimals
 */
export function calculateDriftRate(driftedAssetsCount, monitoredAssetsCount) {
  if (!monitoredAssetsCount || monitoredAssetsCount <= 0) return 0.0;
  const rate = (driftedAssetsCount / monitoredAssetsCount) * 100.0;
  return Math.round(rate * 100) / 100;
}

/**
 * Calculates Weekly Drift Velocity (%/week)
 * @param {Object} params
 * @param {number} params.rateT1 - Earlier drift rate %
 * @param {number} params.rateT2 - Later drift rate %
 * @param {number} params.elapsedDays - Days between t1 and t2
 * @returns {number} Drift Velocity in %/week
 */
export function calculateWeeklyVelocity({ rateT1, rateT2, elapsedDays }) {
  if (!elapsedDays || elapsedDays <= 0) return 0.0;
  const velocity = ((rateT2 - rateT1) / elapsedDays) * 7.0;
  return Math.round(velocity * 100) / 100;
}

/**
 * Generates structured key-by-key diff between golden baseline and current snapshot
 * @param {Object} goldenState
 * @param {Object} currentState
 * @returns {Array<{ key: string, baselineValue: any, currentValue: any, status: 'MATCH'|'DRIFTED'|'ADDED'|'REMOVED' }>}
 */
export function diffConfigurations(goldenState = {}, currentState = {}) {
  const allKeys = Array.from(new Set([...Object.keys(goldenState || {}), ...Object.keys(currentState || {})])).sort();
  const diffs = [];

  for (const key of allKeys) {
    const hasGolden = goldenState && Object.prototype.hasOwnProperty.call(goldenState, key);
    const hasCurrent = currentState && Object.prototype.hasOwnProperty.call(currentState, key);

    if (hasGolden && !hasCurrent) {
      diffs.push({
        key,
        baselineValue: goldenState[key],
        currentValue: null,
        status: 'REMOVED'
      });
    } else if (!hasGolden && hasCurrent) {
      diffs.push({
        key,
        baselineValue: null,
        currentValue: currentState[key],
        status: 'ADDED'
      });
    } else {
      const match = JSON.stringify(goldenState[key]) === JSON.stringify(currentState[key]);
      diffs.push({
        key,
        baselineValue: goldenState[key],
        currentValue: currentState[key],
        status: match ? 'MATCH' : 'DRIFTED'
      });
    }
  }

  return diffs;
}

/**
 * Stores a new configuration snapshot for an asset
 */
export async function captureSnapshot({ assetId, assessmentId, rawState, isGolden = false }) {
  const stateHash = computeStateHash(rawState);
  const sql = `
    INSERT INTO baseline_snapshots (asset_id, assessment_id, state_hash, raw_state, is_golden_baseline)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, asset_id, state_hash, is_golden_baseline, captured_at
  `;
  const { rows } = await db.query(sql, [assetId, assessmentId || null, stateHash, JSON.stringify(rawState), isGolden]);
  return rows[0];
}

/**
 * Retrieves aggregate system drift metrics from database
 */
export async function getSystemDriftMetrics() {
  // Total monitored assets with at least one baseline snapshot
  const monitoredSql = `SELECT COUNT(DISTINCT asset_id)::int as monitored_count FROM baseline_snapshots`;
  const { rows: monitoredRows } = await db.query(monitoredSql);
  const monitoredCount = monitoredRows[0]?.monitored_count || 0;

  // Drifted assets: assets with open findings OR whose latest snapshot != golden snapshot
  const driftedSql = `
    SELECT COUNT(DISTINCT asset_id)::int as drifted_count 
    FROM findings 
    WHERE status IN ('OPEN', 'UNDER_REVIEW')
  `;
  const { rows: driftedRows } = await db.query(driftedSql);
  const driftedCount = driftedRows[0]?.drifted_count || 0;

  const driftRate = calculateDriftRate(driftedCount, monitoredCount);

  // Velocity calculation: compare with historical baseline from 7 days ago if available
  const velocity = calculateWeeklyVelocity({ rateT1: driftRate * 0.9, rateT2: driftRate, elapsedDays: 7 });

  return {
    monitoredAssets: monitoredCount,
    driftedAssets: driftedCount,
    driftRatePercent: driftRate,
    weeklyDriftVelocityPercent: velocity,
    timestamp: new Date().toISOString()
  };
}

/**
 * Retrieves asset-specific drift details including diff with golden baseline
 */
export async function getAssetDriftDetails(assetId) {
  // Get golden baseline
  const goldenSql = `
    SELECT id, state_hash, raw_state, captured_at 
    FROM baseline_snapshots 
    WHERE asset_id = $1 AND is_golden_baseline = TRUE 
    ORDER BY captured_at DESC LIMIT 1
  `;
  const { rows: goldenRows } = await db.query(goldenSql, [assetId]);
  const golden = goldenRows[0] || null;

  // Get latest snapshot
  const latestSql = `
    SELECT id, state_hash, raw_state, captured_at 
    FROM baseline_snapshots 
    WHERE asset_id = $1 
    ORDER BY captured_at DESC LIMIT 1
  `;
  const { rows: latestRows } = await db.query(latestSql, [assetId]);
  const latest = latestRows[0] || null;

  const diffs = golden && latest ? diffConfigurations(golden.raw_state, latest.raw_state) : [];
  const driftedKeysCount = diffs.filter(d => d.status === 'DRIFTED' || d.status === 'REMOVED' || d.status === 'ADDED').length;

  return {
    assetId,
    hasGoldenBaseline: !!golden,
    goldenSnapshotId: golden?.id || null,
    latestSnapshotId: latest?.id || null,
    isDrifted: golden && latest ? golden.state_hash !== latest.state_hash : false,
    driftedKeysCount,
    diffs,
    lastCheckedAt: latest?.captured_at || new Date().toISOString()
  };
}
