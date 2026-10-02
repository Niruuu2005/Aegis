/**
 * Graph-Based Toxic Combination & Attack Path Analysis Engine
 * Correlates SCM configuration drift with public IP exposure, active CVE vulnerabilities,
 * and cloud IAM admin roles (e.g. Wiz / Tenable graph model).
 * Adheres to SCM Enterprise Specification Domain 5.13.
 */

import * as db from '../db/index.js';
import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('finding-service:attackPath');

/**
 * Checks if an IP is a public routable address (non-RFC1918)
 */
function isPublicIp(ip) {
  if (!ip || typeof ip !== 'string') return false;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('127.')) return false;
  if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(ip)) return false;
  return /^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$/.test(ip);
}

/**
 * Calculates Attack Path Blast Radius Score (B_path)
 */
export function calculateBlastRadius({ maxScmScore = 0, exposureWeight = 0.3, iamWeight = 0.0, cveWeight = 0.0 }) {
  // Formula: B_path = min(100.0, (R_scm * 0.40) + (W_exposure * 25.0) + (W_iam * 20.0) + (W_cve * 15.0))
  const score = (maxScmScore * 0.40) + (exposureWeight * 25.0) + (iamWeight * 20.0) + (cveWeight * 15.0);
  const clamped = Math.max(0.0, Math.min(100.0, score));
  return Math.round(clamped * 100) / 100;
}

/**
 * Evaluates graph-based attack path and toxic combinations for an asset
 */
export async function evaluateAttackPath({
  assetId,
  assetMetadata = {},
  cveList = [],
  iamRoles = []
}) {
  if (!assetId) {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/validation-error',
      title: 'Validation Error',
      status: 400,
      detail: 'assetId is required'
    });
  }

  // 1. Fetch active findings for this asset
  const findingSql = `
    SELECT id, control_id, control_title, severity, risk_score, status 
    FROM findings 
    WHERE asset_id = $1 AND status IN ('OPEN', 'UNDER_REVIEW')
    ORDER BY risk_score DESC
  `;
  const { rows: findings } = await db.query(findingSql, [assetId]);

  const maxScmScore = findings.length > 0 ? Math.max(...findings.map(f => parseFloat(f.risk_score) || 0)) : 0;
  const hasHighOrCritScm = findings.some(f => ['CRITICAL', 'HIGH'].includes((f.severity || '').toUpperCase()));

  // 2. Evaluate Exposure Level
  const ip = assetMetadata.ip || assetMetadata.publicIp || '';
  const networkZone = (assetMetadata.networkZone || '').toLowerCase();
  const exposureLevel = (assetMetadata.exposureLevel || '').toLowerCase();

  const isInternetFacing = exposureLevel === 'internet_facing' ||
                           isPublicIp(ip) ||
                           networkZone === 'dmz' ||
                           networkZone === 'public';

  const exposureWeight = isInternetFacing ? 1.0 : (networkZone === 'staging' ? 0.6 : (exposureLevel === 'internal_prod' ? 0.4 : 0.2));

  // 3. Evaluate Cloud IAM Privilege Level
  const hasAdminIam = iamRoles.some(r => {
    const roleName = (r.name || r.roleName || r || '').toLowerCase();
    return roleName.includes('admin') || roleName.includes('owner') || roleName.includes('root') || roleName.includes('cluster-admin');
  });
  const hasStandardIam = iamRoles.length > 0 && !hasAdminIam;
  const iamWeight = hasAdminIam ? 1.0 : (hasStandardIam ? 0.5 : 0.0);

  // 4. Evaluate Exploitable CVEs
  const hasCriticalCve = cveList.some(c => (parseFloat(c.cvss) || 0) >= 7.0 || (c.severity || '').toLowerCase() === 'critical');
  const hasAnyCve = cveList.length > 0;
  const cveWeight = hasCriticalCve ? 1.0 : (hasAnyCve ? 0.5 : 0.0);

  // Toxic Combination Rule:
  // (High/Critical SCM Misconfiguration) AND (Internet Exposure) AND (Admin IAM OR Critical CVE)
  const toxicCombinationDetected = hasHighOrCritScm && isInternetFacing && (hasAdminIam || hasCriticalCve);

  // Calculate Blast Radius
  const blastRadiusScore = calculateBlastRadius({
    maxScmScore,
    exposureWeight,
    iamWeight,
    cveWeight
  });

  // Construct Attack Path Graph (Nodes & Directed Edges)
  const nodes = [
    {
      id: 'node-threat-actor',
      type: 'THREAT_ACTOR',
      label: 'Adversary / Public Internet',
      riskTier: 'UNTRUSTED'
    },
    {
      id: 'node-entrypoint',
      type: 'NETWORK_EXPOSURE',
      label: `Public Exposure: ${ip || (isInternetFacing ? 'Internet Accessible' : 'Internal Gateway')}`,
      details: { ip, networkZone, isInternetFacing }
    },
    {
      id: 'node-target-host',
      type: 'HOST_ASSET',
      label: `Host: ${assetMetadata.hostname || assetId}`,
      details: {
        assetId,
        openFindingsCount: findings.length,
        topFinding: findings[0]?.control_id || 'None',
        topRiskScore: maxScmScore
      }
    }
  ];

  const edges = [
    {
      from: 'node-threat-actor',
      to: 'node-entrypoint',
      relationship: 'INBOUND_RECONNAISSANCE',
      mitreTactic: 'TA0001: Initial Access',
      mitreTechnique: 'T1190: Exploit Public-Facing Application'
    },
    {
      from: 'node-entrypoint',
      to: 'node-target-host',
      relationship: 'EXPLOITS_SCM_MISCONFIGURATION',
      mitreTactic: 'TA0001: Initial Access',
      mitreTechnique: 'T1078: Valid Accounts & Misconfigured Services'
    }
  ];

  let lastNodeId = 'node-target-host';

  if (hasAnyCve) {
    const cveNodeId = 'node-cve-exploit';
    nodes.push({
      id: cveNodeId,
      type: 'VULNERABILITY_EXPLOIT',
      label: `CVE Vulnerability (${cveList[0]?.id || 'Known Exploit'})`,
      details: { cves: cveList }
    });
    edges.push({
      from: lastNodeId,
      to: cveNodeId,
      relationship: 'REMOTE_CODE_EXECUTION',
      mitreTactic: 'TA0002: Execution',
      mitreTechnique: 'T1203: Exploitation for Client Execution'
    });
    lastNodeId = cveNodeId;
  }

  if (hasAdminIam || hasStandardIam) {
    const iamNodeId = 'node-iam-privilege';
    nodes.push({
      id: iamNodeId,
      type: 'CLOUD_IDENTITY',
      label: `Privileged IAM: ${iamRoles[0]?.name || (hasAdminIam ? 'AdministratorAccess' : 'CloudRole')}`,
      details: { hasAdminIam, roles: iamRoles }
    });
    edges.push({
      from: lastNodeId,
      to: iamNodeId,
      relationship: 'CREDENTIAL_ACCESS_AND_PIVOT',
      mitreTactic: 'TA0004: Privilege Escalation',
      mitreTechnique: 'T1552: Unsecured Credentials / IMDSv1'
    });
    lastNodeId = iamNodeId;
  }

  // Crown Jewels node
  nodes.push({
    id: 'node-crown-jewels',
    type: 'CROWN_JEWELS',
    label: 'Critical Assets: Production Database & VPC Infrastructure',
    details: { impact: toxicCombinationDetected ? 'TOTAL_COMPROMISE' : 'PARTIAL_IMPACT' }
  });

  edges.push({
    from: lastNodeId,
    to: 'node-crown-jewels',
    relationship: 'EXFILTRATION_AND_TAKEOVER',
    mitreTactic: 'TA0010: Exfiltration',
    mitreTechnique: 'T1530: Data from Cloud Storage & Core DB'
  });

  const attackPathGraph = { nodes, edges };

  const vectorDetails = [
    { factor: 'SCM Configuration Drift', weight: '40%', score: maxScmScore, status: hasHighOrCritScm ? 'VULNERABLE' : 'STABLE' },
    { factor: 'Network Perimeter Exposure', weight: '25%', status: isInternetFacing ? 'INTERNET_FACING' : 'PROTECTED' },
    { factor: 'Cloud IAM Admin Privileges', weight: '20%', status: hasAdminIam ? 'OVERPRIVILEGED' : (hasStandardIam ? 'STANDARD' : 'NONE') },
    { factor: 'Known CVE Exploitability', weight: '15%', status: hasCriticalCve ? 'CRITICAL_CVE' : (hasAnyCve ? 'PRESENT' : 'CLEAN') }
  ];

  // Persist evaluation
  const sql = `
    INSERT INTO attack_path_evaluations (
      asset_id, blast_radius_score, toxic_combination_detected, attack_path_graph, vector_details
    )
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *
  `;

  const { rows } = await db.query(sql, [
    assetId,
    blastRadiusScore,
    toxicCombinationDetected,
    JSON.stringify(attackPathGraph),
    JSON.stringify(vectorDetails)
  ]);

  logger.info('Evaluated attack path and toxic combinations', {
    assetId,
    blastRadiusScore,
    toxicCombinationDetected
  });

  return {
    evaluationId: rows[0].id,
    assetId,
    blastRadiusScore,
    toxicCombinationDetected,
    attackPathGraph,
    vectorDetails,
    evaluatedAt: rows[0].evaluated_at
  };
}

/**
 * Retrieves the latest attack path evaluation for an asset
 */
export async function getAssetAttackPath(assetId) {
  const sql = `
    SELECT * FROM attack_path_evaluations
    WHERE asset_id = $1
    ORDER BY evaluated_at DESC
    LIMIT 1
  `;
  const { rows } = await db.query(sql, [assetId]);
  return rows[0] || null;
}
