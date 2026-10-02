/**
 * Automated Baseline Auto-Discovery Engine
 * Inspects the configuration state of a reference "Golden Master" host
 * and reverse-engineers an authoritative CIS-compliant baseline policy JSON/YAML.
 * Adheres to SCM Enterprise Specification Domain 5.15.
 */

import * as db from '../db/index.js';
import { ProblemDetailsException } from '@aegis/contracts';
import { captureSnapshot, computeStateHash } from './driftService.js';
import { createLogger } from '@aegis/logger';

const logger = createLogger('finding-service:baselineDiscovery');

// Authoritative CIS Benchmark parameter mapping dictionary
const CIS_PARAM_KNOWLEDGE = {
  // SSH Daemon configuration
  'permitrootlogin': { id: 'CIS-5.2.4', title: 'Ensure SSH PermitRootLogin is disabled', severity: 'CRITICAL', defaultExpected: 'no' },
  'protocol': { id: 'CIS-5.2.1', title: 'Ensure SSH Protocol is set to 2', severity: 'HIGH', defaultExpected: '2' },
  'passwordauthentication': { id: 'CIS-5.2.9', title: 'Ensure SSH PasswordAuthentication is disabled', severity: 'HIGH', defaultExpected: 'no' },
  'x11forwarding': { id: 'CIS-5.2.6', title: 'Ensure SSH X11Forwarding is disabled', severity: 'MEDIUM', defaultExpected: 'no' },
  'maxauthtries': { id: 'CIS-5.2.7', title: 'Ensure SSH MaxAuthTries is set to 4 or less', severity: 'MEDIUM', defaultExpected: '4' },
  'clientaliveinterval': { id: 'CIS-5.2.13', title: 'Ensure SSH ClientAliveInterval is configured', severity: 'LOW', defaultExpected: '300' },
  'clientalivecountmax': { id: 'CIS-5.2.14', title: 'Ensure SSH ClientAliveCountMax is set to 0', severity: 'LOW', defaultExpected: '0' },

  // Kernel sysctl parameters
  'net.ipv4.ip_forward': { id: 'CIS-3.1.1', title: 'Ensure IP forwarding is disabled', severity: 'HIGH', defaultExpected: '0' },
  'net.ipv4.conf.all.send_redirects': { id: 'CIS-3.1.2', title: 'Ensure packet redirect sending is disabled', severity: 'MEDIUM', defaultExpected: '0' },
  'net.ipv4.conf.default.send_redirects': { id: 'CIS-3.1.2', title: 'Ensure default packet redirect sending is disabled', severity: 'MEDIUM', defaultExpected: '0' },
  'net.ipv4.conf.all.accept_source_route': { id: 'CIS-3.2.1', title: 'Ensure source routed packets are not accepted', severity: 'HIGH', defaultExpected: '0' },
  'fs.suid_dumpable': { id: 'CIS-1.5.1', title: 'Ensure core dumps are restricted', severity: 'HIGH', defaultExpected: '0' },

  // Account & password aging parameters
  'pass_max_days': { id: 'CIS-5.4.1.1', title: 'Ensure password expiration is 90 days or less', severity: 'MEDIUM', defaultExpected: '90' },
  'pass_min_days': { id: 'CIS-5.4.1.2', title: 'Ensure minimum days between password changes is 7 or more', severity: 'MEDIUM', defaultExpected: '7' },
  'pass_warn_age': { id: 'CIS-5.4.1.3', title: 'Ensure password expiration warning is 7 days or more', severity: 'LOW', defaultExpected: '7' }
};

/**
 * Reverse-engineers a benchmark policy and stores a golden baseline from reference target configuration
 */
export async function discoverBaselineFromHost({
  assetId,
  referenceTarget = {},
  rawState = {},
  benchmarkType = 'CIS',
  title
}) {
  if (!assetId) {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/validation-error',
      title: 'Validation Error',
      status: 400,
      detail: 'assetId of reference host is required'
    });
  }

  if (!rawState || typeof rawState !== 'object' || Object.keys(rawState).length === 0) {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/validation-error',
      title: 'Validation Error',
      status: 400,
      detail: 'rawState object with configuration parameters is required'
    });
  }

  const controls = [];
  const entries = Object.entries(rawState);

  for (const [key, value] of entries) {
    const normKey = key.toLowerCase();
    const knowledge = CIS_PARAM_KNOWLEDGE[normKey];

    if (knowledge) {
      controls.push({
        id: knowledge.id,
        title: knowledge.title,
        severity: knowledge.severity,
        category: key.includes('.') ? 'Kernel / sysctl' : (normKey.startsWith('pass_') ? 'Account Policy' : 'SSH Configuration'),
        parameterKey: key,
        discoveredValue: value,
        expectedValue: String(value),
        remediationGuidance: `Configure ${key} = ${value} in system configuration to match Golden Master.`
      });
    } else {
      // Dynamic parameter discovery for arbitrary configuration items
      controls.push({
        id: `AUTODISC-${key.toUpperCase().replace(/[^A-Z0-9_]/g, '_')}`,
        title: `Verify ${key} matches golden master specification`,
        severity: 'MEDIUM',
        category: 'Discovered Configuration Baseline',
        parameterKey: key,
        discoveredValue: value,
        expectedValue: String(value),
        remediationGuidance: `Ensure ${key} matches reference golden state: ${JSON.stringify(value)}`
      });
    }
  }

  // Sort controls deterministically
  controls.sort((a, b) => a.id.localeCompare(b.id));

  const stateHash = computeStateHash(rawState);
  const baselineTitle = title || `Golden Baseline: ${referenceTarget.hostname || assetId} (${benchmarkType})`;

  const policyDraft = {
    policyTitle: baselineTitle,
    benchmarkType,
    profile: 'Level 1 - Server Golden Profile',
    targetOs: referenceTarget.osType || 'linux',
    referenceAssetId: assetId,
    stateHash,
    totalDiscoveredControls: controls.length,
    generatedAt: new Date().toISOString(),
    controls
  };

  // Record golden baseline snapshot in finding_db
  const snapshot = await captureSnapshot({
    assetId,
    rawState,
    isGolden: true
  });

  logger.info('Auto-discovered golden baseline from reference target', {
    assetId,
    snapshotId: snapshot.id,
    stateHash,
    totalControls: controls.length
  });

  return {
    baselineSnapshotId: snapshot.id,
    assetId,
    stateHash,
    totalDiscoveredControls: controls.length,
    policyDraft,
    capturedAt: snapshot.captured_at
  };
}

/**
 * Lists all registered golden baselines across fleet
 */
export async function listGoldenBaselines({ limit = 50, offset = 0 } = {}) {
  const countRes = await db.query('SELECT COUNT(*)::int as total FROM baseline_snapshots WHERE is_golden_baseline = TRUE');
  const total = countRes.rows[0]?.total || 0;

  const sql = `
    SELECT id, asset_id, assessment_id, captured_at, state_hash, raw_state, is_golden_baseline
    FROM baseline_snapshots
    WHERE is_golden_baseline = TRUE
    ORDER BY captured_at DESC
    LIMIT $1 OFFSET $2
  `;
  const { rows } = await db.query(sql, [limit, offset]);

  return {
    items: rows,
    pagination: {
      total,
      limit: Number(limit),
      offset: Number(offset)
    }
  };
}
