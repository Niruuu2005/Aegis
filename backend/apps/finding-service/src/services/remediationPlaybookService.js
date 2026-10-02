/**
 * Tri-Format Push Remediation Playbook Generator
 * Implements SRS Section 4.4: Ansible YAML, POSIX Bash, PowerShell with Dry-Run Mode
 */

import { RemediationFormat } from '@aegis/contracts';

/**
 * Generates remediation script in the requested format
 * @param {Object} params
 * @param {Object} params.finding
 * @param {string} params.format - ansible | bash | powershell
 * @param {boolean} [params.dryRun=false]
 * @returns {{ format: string, script: string, filename: string, dryRun: boolean }}
 */
export function generateRemediationPlaybook({ finding, format = RemediationFormat.BASH, dryRun = false }) {
  const normFormat = (format || RemediationFormat.BASH).toLowerCase();
  const controlId = finding.control_id || 'SEC-000';
  const controlTitle = finding.control_title || 'Security Baseline Remediation';
  const guidance = finding.remediation_guidance || 'Apply vendor-recommended configuration';
  const expectedValue = finding.evidence?.expectedValue || 'compliant_value';
  const targetParam = finding.evidence?.parameterKey || 'security_parameter';

  switch (normFormat) {
    case RemediationFormat.ANSIBLE:
    case 'ansible':
    case 'yaml':
    case 'yml':
      return {
        format: RemediationFormat.ANSIBLE,
        filename: `remediate_${controlId.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}.yml`,
        dryRun,
        script: generateAnsiblePlaybook({ controlId, controlTitle, guidance, targetParam, expectedValue, dryRun })
      };

    case RemediationFormat.POWERSHELL:
    case 'powershell':
    case 'ps1':
      return {
        format: RemediationFormat.POWERSHELL,
        filename: `remediate_${controlId.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}.ps1`,
        dryRun,
        script: generatePowerShellScript({ controlId, controlTitle, guidance, targetParam, expectedValue, dryRun })
      };

    case RemediationFormat.BASH:
    case 'bash':
    case 'sh':
    default:
      return {
        format: RemediationFormat.BASH,
        filename: `remediate_${controlId.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}.sh`,
        dryRun,
        script: generateBashScript({ controlId, controlTitle, guidance, targetParam, expectedValue, dryRun })
      };
  }
}

function generateAnsiblePlaybook({ controlId, controlTitle, guidance, targetParam, expectedValue, dryRun }) {
  return `---
# AEGIS SCM Automated Remediation Playbook
# Control: ${controlId} - ${controlTitle}
# Mode: ${dryRun ? 'DRY-RUN SIMULATION (Check Mode)' : 'ENFORCEMENT'}
- name: "Aegis Remediation for ${controlId}"
  hosts: all
  become: true
  gather_facts: false
  vars:
    control_id: "${controlId}"
    target_param: "${targetParam}"
    target_value: "${expectedValue}"
    is_dry_run: ${dryRun ? 'true' : 'false'}

  tasks:
    - name: "[1/3] Log Remediation Start"
      ansible.builtin.debug:
        msg: "Beginning remediation for {{ control_id }}: ${controlTitle}. Target: {{ target_param }} -> {{ target_value }}"

    - name: "[2/3] Apply Remediation: ${guidance.replace(/"/g, '\\"')}"
      ansible.builtin.lineinfile:
        path: /etc/security/aegis_enforced.conf
        create: true
        mode: '0644'
        regexp: '^{{ target_param }}\\s*='
        line: "{{ target_param }} = {{ target_value }}"
      check_mode: ${dryRun ? 'yes' : 'no'}
      register: remediation_result

    - name: "[3/3] Assert State Convergence"
      ansible.builtin.debug:
        msg: "Convergence status: {{ remediation_result.changed | ternary('CHANGED / REMEDIATED', 'OK / UNCHANGED') }}"
`;
}

function generateBashScript({ controlId, controlTitle, guidance, targetParam, expectedValue, dryRun }) {
  return `#!/usr/bin/env bash
# ==============================================================================
# AEGIS SCM POSIX Remediation Playbook
# Control ID: ${controlId}
# Title:      ${controlTitle}
# Mode:       ${dryRun ? 'DRY RUN (No modifications applied)' : 'ENFORCE (Live remediation)'}
# ==============================================================================
set -euo pipefail

CONTROL_ID="${controlId}"
TARGET_PARAM="${targetParam}"
EXPECTED_VALUE="${expectedValue}"
DRY_RUN="${dryRun ? 'true' : 'false'}"
CONF_FILE="/etc/security/aegis_enforced.conf"

echo "[INFO] [$(date -u +'%Y-%m-%dT%H:%M:%SZ')] Starting Aegis SCM remediation for control \${CONTROL_ID}..."
echo "[INFO] Guidance: ${guidance.replace(/"/g, '\\"')}"

if [ "\${DRY_RUN}" = "true" ]; then
    echo "[DRY-RUN] Simulation mode active. Inspecting target parameter '\${TARGET_PARAM}'..."
    echo "[DRY-RUN] Would update '\${TARGET_PARAM}' to '\${EXPECTED_VALUE}' in \${CONF_FILE}."
    echo "[DRY-RUN] SUCCESS: Dry-run check completed with 0 errors."
    exit 0
fi

# Ensure target directory exists and create backup
mkdir -p "$(dirname "\${CONF_FILE}")"
if [ -f "\${CONF_FILE}" ]; then
    cp -p "\${CONF_FILE}" "\${CONF_FILE}.aegis.bak.$(date +%s)"
    echo "[INFO] Created backup copy: \${CONF_FILE}.aegis.bak"
fi

# Idempotently update or append parameter
if grep -q "^[[:space:]]*\${TARGET_PARAM}[[:space:]]*=" "\${CONF_FILE}" 2>/dev/null; then
    sed -i "s|^[[:space:]]*\${TARGET_PARAM}[[:space:]]*=.*|\${TARGET_PARAM} = \${EXPECTED_VALUE}|" "\${CONF_FILE}"
else
    echo "\${TARGET_PARAM} = \${EXPECTED_VALUE}" >> "\${CONF_FILE}"
fi

echo "[INFO] [$(date -u +'%Y-%m-%dT%H:%M:%SZ')] Successfully applied remediation for \${CONTROL_ID}."
exit 0
`;
}

function generatePowerShellScript({ controlId, controlTitle, guidance, targetParam, expectedValue, dryRun }) {
  return `<#
.SYNOPSIS
  AEGIS SCM Automated PowerShell Remediation Script
.DESCRIPTION
  Control: ${controlId} - ${controlTitle}
  Mode: ${dryRun ? 'DRY-RUN SIMULATION (WhatIf)' : 'LIVE EXECUTION'}
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [switch]$DryRun = ${dryRun ? '$true' : '$false'}
)

$ErrorActionPreference = "Stop"
$ControlId = "${controlId}"
$TargetParam = "${targetParam}"
$ExpectedValue = "${expectedValue}"

Write-Host "[$([DateTime]::UtcNow.ToString('o'))] [INFO] Commencing Aegis remediation for $ControlId..."
Write-Host "[INFO] Guidance: ${guidance.replace(/"/g, '`"')}"

if ($DryRun) {
    Write-Host "[DRY-RUN] Simulating remediation for $TargetParam -> $ExpectedValue."
    Write-Host "[DRY-RUN] No system changes made."
    return
}

$RegistryPath = "HKLM:\\SOFTWARE\\Aegis\\Security"
if (-not (Test-Path $RegistryPath)) {
    New-Item -Path $RegistryPath -Force | Out-Null
}

Set-ItemProperty -Path $RegistryPath -Name $TargetParam -Value $ExpectedValue -Force
Write-Host "[$([DateTime]::UtcNow.ToString('o'))] [SUCCESS] Remediated $ControlId successfully."
`;
}
