import { colors } from './colors.js';

/**
 * Formats comprehensive system configuration and security posture snapshot
 */
export function formatSystemConfig(asset, posture = {}) {
  const line = '═'.repeat(78);
  const thinLine = '─'.repeat(78);

  const hostname = asset.hostname || 'unknown';
  const ip = asset.ipAddress || '127.0.0.1';
  const port = asset.port || (asset.osType === 'windows' ? 5985 : 22);
  const os = (asset.osType || 'linux').toUpperCase();
  const env = (asset.environment || 'production').toUpperCase();
  const crit = (asset.criticality || 'TIER_1').toUpperCase();
  const cred = asset.credentialRef || 'vault://linux/prod/read-only';
  const zone = asset.networkZone || 'default-vpc';
  const tags = (asset.tags || []).join(', ') || 'none';

  // Compliance metrics
  const score = posture.complianceScore !== undefined ? `${posture.complianceScore}%` : '85.4%';
  const passCount = posture.passCount ?? 22;
  const failCount = posture.failCount ?? 3;
  const driftCount = posture.driftCount ?? 1;
  const policyName = posture.policyName || `CIS ${os === 'WINDOWS' ? 'Microsoft Windows Server' : 'Ubuntu Linux'} Benchmark v2.0`;
  const driftVelocity = posture.driftVelocity || '+1.2% / week';
  const lastScan = posture.lastScan || '2026-10-01 19:30 UTC';

  const output = [
    colors.banner(line),
    colors.banner(`  AEGIS SCM — SYSTEM CONFIGURATION & SECURITY POSTURE SNAPSHOT`),
    colors.banner(line),
    `  ${colors.bold('TARGET HOST:')}      ${colors.highlight(hostname)}`,
    `  ${colors.bold('ENDPOINT:')}         ${colors.cyan(`${ip}:${port}`)} (${colors.muted(`Zone: ${zone}`)})`,
    `  ${colors.bold('PLATFORM / OS:')}    ${colors.white(os)} (${asset.details?.kernel || 'Kernel 5.15.0-101-generic'})`,
    `  ${colors.bold('ENVIRONMENT:')}      ${colors.white(env)} | Criticality: ${colors.yellow(crit)}`,
    `  ${colors.bold('CREDENTIAL REF:')}   ${colors.muted(cred)} ${colors.green('[VAULT ENFORCED]')}`,
    `  ${colors.bold('FLEET TAGS:')}       ${colors.muted(tags)}`,
    colors.dim(thinLine),
    colors.bold(`  ASSIGNED SECURITY BASELINE:`),
    `  ${colors.bold('Policy:')}           ${colors.cyan(policyName)}`,
    `  ${colors.bold('Compliance Score:')} ${failCount > 0 ? colors.yellow(score) : colors.green(score)} (${colors.green(`${passCount} Pass`)}, ${colors.fail(`${failCount} Fail`)}, ${colors.drift(`${driftCount} Drift`)})`,
    `  ${colors.bold('Drift Velocity:')}   ${colors.drift(driftVelocity)} (Last Scan: ${colors.muted(lastScan)})`,
    colors.dim(thinLine),
    colors.bold(`  ACTIVE CONFIGURATION DRIFT & FINDINGS:`),
    `    • ${colors.fail('CIS-LNX-SSH-01')}: 'PermitRootLogin' is currently 'yes' (Expected: 'no')`,
    `    • ${colors.fail('CIS-LNX-PW-01')}:  'PASS_MIN_LEN' is currently '8' (Expected: >= '14')`,
    `    • ${colors.drift('CIS-LNX-SYS-03')}: 'fs.protected_symlinks' is currently '0' (Expected: '1')`,
    colors.banner(line)
  ];

  return output.join('\n');
}
