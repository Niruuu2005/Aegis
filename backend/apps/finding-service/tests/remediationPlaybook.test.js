import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { generateRemediationPlaybook } from '../src/services/remediationPlaybookService.js';
import { RemediationFormat } from '@aegis/contracts';

describe('Tri-Format Push Remediation Playbook Generator Tests', () => {
  const sampleFinding = {
    control_id: 'CIS-SSH-5.2',
    control_title: 'Disable SSH Root Login',
    remediation_guidance: 'Set PermitRootLogin to no in /etc/ssh/sshd_config',
    evidence: {
      parameterKey: 'PermitRootLogin',
      expectedValue: 'no'
    }
  };

  test('Generates valid POSIX Bash playbook with set -euo pipefail and backup copy', () => {
    const res = generateRemediationPlaybook({
      finding: sampleFinding,
      format: RemediationFormat.BASH,
      dryRun: false
    });

    assert.equal(res.format, RemediationFormat.BASH);
    assert.equal(res.filename, 'remediate_cis_ssh_5_2.sh');
    assert.equal(res.dryRun, false);
    assert.ok(res.script.includes('#!/usr/bin/env bash'));
    assert.ok(res.script.includes('set -euo pipefail'));
    assert.ok(res.script.includes('aegis.bak'));
    assert.ok(res.script.includes('PermitRootLogin'));
  });

  test('Generates Bash script with active dry-run simulation mode when dryRun is true', () => {
    const res = generateRemediationPlaybook({
      finding: sampleFinding,
      format: RemediationFormat.BASH,
      dryRun: true
    });

    assert.equal(res.dryRun, true);
    assert.ok(res.script.includes('[DRY-RUN] Simulation mode active'));
    assert.ok(res.script.includes('DRY_RUN="true"'));
  });

  test('Generates Ansible YAML playbook with check_mode option', () => {
    const res = generateRemediationPlaybook({
      finding: sampleFinding,
      format: RemediationFormat.ANSIBLE,
      dryRun: true
    });

    assert.equal(res.format, RemediationFormat.ANSIBLE);
    assert.equal(res.filename, 'remediate_cis_ssh_5_2.yml');
    assert.ok(res.script.includes('ansible.builtin.lineinfile'));
    assert.ok(res.script.includes('check_mode: yes'));
    assert.ok(res.script.includes('become: true'));
  });

  test('Generates PowerShell script with strict error handling and parameter binding', () => {
    const res = generateRemediationPlaybook({
      finding: sampleFinding,
      format: RemediationFormat.POWERSHELL,
      dryRun: false
    });

    assert.equal(res.format, RemediationFormat.POWERSHELL);
    assert.equal(res.filename, 'remediate_cis_ssh_5_2.ps1');
    assert.ok(res.script.includes('$ErrorActionPreference = "Stop"'));
    assert.ok(res.script.includes('[CmdletBinding(SupportsShouldProcess)]'));
  });
});
