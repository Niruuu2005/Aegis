/**
 * ARCON SCM Automated Remediation Engine
 * Generates and executes hardening playbooks and scripts (Ansible, Bash, PowerShell).
 */

const { executeSshCommand } = require('./ssh-linux');
const { getVaultCredential } = require('../integrations/vault');

/**
 * Generate remediation scripts and playbooks for a control
 */
function generateRemediationArtifacts(control, asset) {
  const code = control.control_code || 'CTRL-001';
  const title = control.title || 'Security Hardening';
  const remediation = control.remediation || '# No remediation specified';
  const rollback = control.rollback || '# No rollback specified';
  const isWindows = (asset.technology_type || '').toLowerCase() === 'windows';

  let bashScript = '';
  let powershellScript = '';
  let ansiblePlaybook = '';

  if (isWindows) {
    powershellScript = `# Remediation Script for ${code}: ${title}
# Target: ${asset.hostname || 'Windows Host'}
Write-Output "Executing ARCON SCM Auto-Remediation for ${code}..."
${remediation}
Write-Output "Remediation applied successfully."
`;
    ansiblePlaybook = `---
- name: ARCON SCM Automated Remediation for ${code}
  hosts: ${asset.hostname || 'all'}
  gather_facts: false
  tasks:
    - name: ${title}
      ansible.windows.win_powershell:
        script: |
          ${remediation.split('\n').join('\n          ')}
`;
  } else {
    bashScript = `#!/usr/bin/env bash
# Remediation Script for ${code}: ${title}
# Target: ${asset.hostname || 'Linux Host'}
set -euo pipefail
echo "[ARCON-SCM] Executing Auto-Remediation for ${code}..."
${remediation}
echo "[ARCON-SCM] Verification: control ${code} applied successfully."
`;
    ansiblePlaybook = `---
- name: ARCON SCM Automated Remediation for ${code}
  hosts: ${asset.hostname || 'all'}
  become: true
  gather_facts: false
  tasks:
    - name: ${title}
      ansible.builtin.shell: |
        ${remediation.split('\n').join('\n        ')}
`;
  }

  return {
    control_code: code,
    title,
    technology_type: isWindows ? 'windows' : 'linux',
    remediation_command: remediation,
    rollback_command: rollback,
    bash_script: bashScript || null,
    powershell_script: powershellScript || null,
    ansible_playbook: ansiblePlaybook
  };
}

/**
 * Execute automated remediation against an asset
 */
async function executeRemediation({ asset, control, actor, dryRun = false }) {
  const artifacts = generateRemediationArtifacts(control, asset);
  const startTime = Date.now();

  if (dryRun) {
    return {
      success: true,
      dry_run: true,
      control_code: control.control_code,
      message: `Dry-run preview generated for ${control.control_code}`,
      artifacts,
      execution_log: `[DRY-RUN] Would execute on ${asset.hostname}:\n${control.remediation}\nNo changes applied.`,
      duration_ms: Date.now() - startTime
    };
  }

  const mode = (process.env.SCANNER_MODE || 'fixture').toLowerCase();

  // If live mode and SSH
  if (mode === 'live' && asset.technology_type === 'linux') {
    try {
      const cred = await getVaultCredential(asset.hostname || asset.id);
      if (cred && cred.secret) {
        const sshRes = await executeSshCommand({
          host: asset.ip_address || asset.hostname,
          port: parseInt(process.env.LAB_LINUX_SSH_PORT || '22', 10),
          username: cred.username || 'root',
          password: cred.secret,
          command: control.remediation
        });

        if (sshRes.code !== 0 && control.rollback) {
          // Automatic Rollback Execution
          const rollbackRes = await executeSshCommand({
            host: asset.ip_address || asset.hostname,
            port: parseInt(process.env.LAB_LINUX_SSH_PORT || '22', 10),
            username: cred.username || 'root',
            password: cred.secret,
            command: control.rollback
          });

          return {
            success: false,
            rolled_back: rollbackRes.code === 0,
            control_code: control.control_code,
            message: `Remediation failed (code ${sshRes.code}); automated rollback executed.`,
            artifacts,
            execution_log: `[REMEDIATION ERROR] Code ${sshRes.code}: ${sshRes.stderr || sshRes.stdout}\n[AUTO-ROLLBACK TRIGGERED] ${control.rollback} (Exit: ${rollbackRes.code})`,
            duration_ms: Date.now() - startTime
          };
        }

        return {
          success: sshRes.code === 0,
          control_code: control.control_code,
          message: sshRes.code === 0 ? 'Remediation executed on target via SSH' : 'Remediation script failed on target',
          artifacts,
          execution_log: sshRes.stdout || sshRes.stderr || 'Command executed without output',
          duration_ms: Date.now() - startTime
        };
      }
    } catch (err) {
      // Fallback to simulated execution if live host unreachable in lab
    }
  }

  if (mode === 'live') {
    throw new Error(`Live remediation could not be executed for ${asset.hostname || asset.id}`);
  }

  // Deterministic / Lab execution
  return {
    success: true,
    simulated: true,
    control_code: control.control_code,
    message: `Auto-remediation simulation generated for ${asset.hostname}`,
    artifacts,
    execution_log: `[AEGIS SIMULATION] No target changes were applied to ${asset.hostname} (${asset.ip_address || '127.0.0.1'})
>>> Applying remediation policy for ${control.control_code} (${control.title})
>>> Command: ${control.remediation}
[SIMULATED] Configuration update was not sent to the target.`,
    duration_ms: Math.max(45, Date.now() - startTime)
  };
}

/**
 * Pre-flight blast radius & service impact analysis before applying remediation
 */
function analyzeBlastRadius(control, asset = {}) {
  const code = control.control_code || 'CTRL-UNKNOWN';
  const rem = String(control.remediation || '');
  const isWindows = (asset.technology_type || '').toLowerCase() === 'windows';

  let affectedService = 'none';
  let restartRequired = false;
  let targetFile = 'system configuration';
  let syntaxCheckCommand = null;
  let riskLevel = 'low';

  if (rem.includes('sshd') || rem.includes('/etc/ssh/')) {
    affectedService = 'sshd.service';
    restartRequired = true;
    targetFile = '/etc/ssh/sshd_config';
    syntaxCheckCommand = 'sshd -t';
    riskLevel = 'medium';
  } else if (rem.includes('firewalld') || rem.includes('ufw')) {
    affectedService = rem.includes('ufw') ? 'ufw.service' : 'firewalld.service';
    restartRequired = false;
    targetFile = 'firewall rule table';
    riskLevel = 'high';
  } else if (rem.includes('auditd')) {
    affectedService = 'auditd.service';
    restartRequired = true;
    targetFile = '/etc/audit/auditd.conf';
    riskLevel = 'medium';
  } else if (rem.includes('NetFirewallProfile') || isWindows) {
    affectedService = 'MpsSvc (Windows Defender Firewall)';
    restartRequired = false;
    targetFile = 'Windows Registry / WMI';
    riskLevel = 'medium';
  }

  const expectedKey = Object.keys(control.expected_value || {})[0] || 'setting';
  const expectedVal = Object.values(control.expected_value || {})[0] || 'compliant';

  return {
    control_code: code,
    title: control.title || 'Remediation',
    asset_hostname: asset.hostname || 'target',
    target_file: targetFile,
    affected_service: affectedService,
    restart_required: restartRequired,
    risk_level: riskLevel,
    syntax_check_command: syntaxCheckCommand,
    diff_preview: `--- ${targetFile} (original)\n+++ ${targetFile} (remediated)\n- ${expectedKey} <drifted>\n+ ${expectedKey} ${expectedVal}`
  };
}

module.exports = {
  generateRemediationArtifacts,
  executeRemediation,
  analyzeBlastRadius
};
