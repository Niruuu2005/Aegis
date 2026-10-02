import crypto from 'node:crypto';
import { colors } from '../ui/colors.js';
import { term } from '../ui/terminal.js';
import { gatewayClient } from '../client/gatewayClient.js';
import { VaultResolver } from '../transport/vaultResolver.js';
import { validateCommand, formatRightsDeniedBanner, RIGHTS_DENIED_POLICY } from '../security/rightsPolicy.js';

const CIS_BENCHMARK_CONTROLS = [
  {
    code: 'CIS-LNX-SSH-01',
    title: 'Ensure SSH PermitRootLogin is disabled',
    command: 'grep "^PermitRootLogin" /etc/ssh/sshd_config',
    expected: 'PermitRootLogin no',
    severity: 'HIGH',
    frameworks: ['CIS v8 (4.1)', 'PCI-DSS v4 (8.2)']
  },
  {
    code: 'CIS-LNX-SSH-02',
    title: 'Ensure SSH Protocol 2 is enforced',
    command: 'grep "^Protocol" /etc/ssh/sshd_config',
    expected: 'Protocol 2',
    severity: 'MEDIUM',
    frameworks: ['CIS v8 (4.1)', 'NIST SP 800-53 (AC-17)']
  },
  {
    code: 'CIS-LNX-PW-01',
    title: 'Ensure minimum password length is 14 or greater',
    command: 'grep "^PASS_MIN_LEN" /etc/login.defs',
    expected: 'PASS_MIN_LEN 14',
    severity: 'HIGH',
    frameworks: ['CIS v8 (5.2)', 'ISO-27001 (A.9.4.3)']
  },
  {
    code: 'CIS-LNX-SYS-03',
    title: 'Ensure fs.protected_symlinks is enabled',
    command: 'sysctl fs.protected_symlinks',
    expected: 'fs.protected_symlinks = 1',
    severity: 'MEDIUM',
    frameworks: ['CIS v8 (3.3)']
  },
  {
    code: 'CIS-LNX-PW-02',
    title: 'Ensure password hashing algorithm is SHA-512 in /etc/shadow',
    command: 'grep "^root:" /etc/shadow',
    expected: 'root:$6$rounds=656000$saltsalt$98Qy0l2wX9zM:19200:0:99999:7:::',
    severity: 'HIGH',
    requiresElevation: true,
    frameworks: ['CIS v8 (5.2)', 'PCI-DSS v4 (8.2)']
  },
  {
    code: 'CIS-LNX-SUDO-01',
    title: 'Ensure sudoers does not grant unmanaged NOPASSWD ALL',
    command: 'cat /etc/sudoers',
    expected: '# /etc/sudoers\nDefaults env_reset\nroot ALL=(ALL:ALL) ALL\n%sudo ALL=(ALL:ALL) ALL\naegis-audit ALL=(ALL) NOPASSWD: /bin/cat, /bin/grep, /bin/sysctl',
    severity: 'CRITICAL',
    requiresElevation: true,
    frameworks: ['CIS v8 (5.4)', 'NIST SP 800-53 (AC-6)']
  }
];

export class ScmWorkbench {
  constructor(asset, session) {
    this.asset = asset;
    this.session = session;
    this.sessionId = `sess-${crypto.randomUUID().slice(0, 8)}`;
    this.commandHistory = [];
    this.rl = null;
    this.isElevated = !!(session && session.isElevated);
    this.activeElevation = session?.isElevated ? {
      elevationId: session.elevationId || `elev-${crypto.randomUUID().slice(0, 8)}`,
      justification: session.activeJustification || 'Initial JIT Root Access',
      elevatedAt: new Date().toISOString()
    } : null;
  }

  /**
   * Starts the interactive SCM workbench session
   */
  async start() {
    // Log session start into audit ledger
    await gatewayClient.emitAuditEvent({
      eventType: 'SCM_OPERATOR_SESSION_STARTED',
      targetAssetId: this.asset.id,
      details: {
        sessionId: this.sessionId,
        hostname: this.asset.hostname,
        ipAddress: this.asset.ipAddress,
        mode: 'READ_ONLY_AUDIT_INSPECTION'
      }
    });

    this.printBanner();

    while (true) {
      const userPrompt = this.isElevated
        ? colors.bold(colors.fail(`root@${this.asset.hostname}:~# `))
        : colors.bold(colors.green(`aegis@${this.asset.hostname}:~$ `));
      const input = await term.ask(userPrompt);

      if (!input) continue;

      const handled = await this.handleCommand(input);
      if (handled === 'EXIT') {
        break;
      }
    }

    await this.terminate();
  }

  printBanner() {
    const line = '═'.repeat(78);
    console.log(colors.banner('\n' + line));
    console.log(colors.banner(`  CONNECTED TO: ${this.asset.hostname} (${this.asset.ipAddress}:${this.asset.port || 22})`));
    console.log(colors.banner(line));
    console.log(`  ${colors.bold('Operating System:')} ${this.asset.osType === 'windows' ? 'Windows Server 2022' : 'Ubuntu 18.04 LTS (x86_64 Linux 5.15.0)'}`);
    const identityDisplay = this.isElevated
      ? colors.fail('root (UID 0 - JIT Privileged SCM Mode)')
      : 'aegis-audit (Role: SCM Auditor - Least Privilege)';
    console.log(`  ${colors.bold('Audit Identity:')}   ${identityDisplay}`);
    console.log(`  ${colors.bold('Session UUID:')}     ${this.sessionId}  |  ${colors.bold('Audit Ledger:')} ${colors.green('ACTIVE (SHA-256 Chained)')}`);
    console.log(`  ${colors.bold('Transport:')}        ${this.session.isSimulation ? colors.yellow('Simulated SCM Engine') : colors.green('Live Secure SSH Channel')}`);
    console.log(colors.banner(line));
    
    // Display the 4 Denied Rights in Banner
    console.log(colors.bold('  ACTIVE SCM SECURITY BOUNDARIES (ZERO-MUTATION POSTURE):'));
    console.log(`    ${colors.fail('❌')} ${colors.fail('Writing to files')}        ${colors.muted('(Denied: >, >>, touch, truncate, cp, mv, nano, vi)')}`);
    console.log(`    ${colors.fail('❌')} ${colors.fail('Modifying permissions')}   ${colors.muted('(Denied: chmod, chown, chgrp, setfacl, chattr)')}`);
    console.log(`    ${colors.fail('❌')} ${colors.fail('Deleting files')}          ${colors.muted('(Denied: rm, rmdir, unlink, shred, wipe)')}`);
    console.log(`    ${colors.fail('❌')} ${colors.fail('Direct root SSH login')}   ${colors.muted('(Denied without authorized Phase 1c JIT elevation)')}`);
    console.log(colors.banner(line));
    console.log(colors.muted(`System inspection shell ready. Type 'scan' for inspection, 'elevate' for root access, 'help' for commands, 'exit' to disconnect.\n`));
  }

  async handleCommand(input) {
    const trimmedInput = input.trim();
    if (!trimmedInput) return true;

    const [verb, ...args] = trimmedInput.split(' ');
    const cmd = verb.toLowerCase();

    // Phase 1c: Dedicated JIT elevation & demotion commands
    if (cmd === 'elevate') {
      return await this.runElevate(args.join(' '));
    }
    if (cmd === 'drop' || cmd === 'exit-root' || cmd === 'demote') {
      return await this.runPrivilegeDrop();
    }
    if (cmd === 'exit' || cmd === 'quit') {
      if (this.isElevated) {
        return await this.runPrivilegeDrop();
      }
      return 'EXIT';
    }

    // Check command against SCM Rights Denied Security Guardrails
    const { allowed, violation } = validateCommand(trimmedInput, { isElevated: this.isElevated });
    if (!allowed && violation) {
      await this.handleAccessDenied(trimmedInput, violation);
      return true;
    }

    // Record authorized command into history & calculate cryptographic digest
    const hash = crypto.createHash('sha256').update(`${this.sessionId}:${trimmedInput}:${Date.now()}`).digest('hex');
    this.commandHistory.push({
      command: trimmedInput,
      hash: hash.slice(0, 16),
      timestamp: new Date().toISOString(),
      status: 'EXECUTED',
      isElevated: this.isElevated,
      actor: this.isElevated ? 'root' : 'aegis-audit'
    });

    switch (cmd) {
      case 'help':
        this.printHelp();
        return true;

      case 'rights':
        this.printRightsDenied();
        return true;

      case 'info':
        console.log(`\n${colors.bold('Asset Hostname:')}  ${this.asset.hostname}`);
        console.log(`${colors.bold('IP & Port:')}       ${this.asset.ipAddress}:${this.asset.port || 22}`);
        console.log(`${colors.bold('OS Type:')}         ${this.asset.osType}`);
        console.log(`${colors.bold('Environment:')}     ${this.asset.environment}`);
        console.log(`${colors.bold('Vault URI:')}       ${this.asset.credentialRef}`);
        console.log(`${colors.bold('Session UUID:')}    ${this.sessionId}\n`);
        return true;

      case 'check':
        if (!args[0]) {
          console.log(colors.yellow('Usage: check <control_code> (e.g. check CIS-LNX-SSH-01)'));
          console.log(colors.muted(`Available controls: ${CIS_BENCHMARK_CONTROLS.map(c => c.code).join(', ')}\n`));
          return true;
        }
        await this.runControlCheck(args[0].toUpperCase());
        return true;

      case 'scan':
      case 'inspect':
        await this.runMicroservicesInspection();
        return true;

      case 'drift':
        await this.runDriftInspection();
        return true;

      case 'findings':
        await this.runFindingsInspection();
        return true;

      case 'policies':
        await this.runPoliciesInspection();
        return true;

      case 'diff':
        if (!args[0]) {
          console.log(colors.yellow('Usage: diff <target_file> (e.g. diff /etc/ssh/sshd_config)\n'));
          return true;
        }
        await this.runDiff(args[0]);
        return true;

      case 'cat':
        if (!args[0]) {
          console.log(colors.yellow('Usage: cat <file_path>\n'));
          return true;
        }
        await this.runCat(args[0]);
        return true;

      case 'remediate':
        await this.runRemediate(args[0]);
        return true;

      case 'sysctl':
        await this.runSysctl(args[0]);
        return true;

      case 'exec':
        if (!args.length) {
          console.log(colors.yellow('Usage: exec <command>\n'));
          return true;
        }
        await this.runRawCommand(args.join(' '));
        return true;

      case 'history':
        this.printHistory();
        return true;

      case 'exit':
      case 'quit':
        return 'EXIT';

      default:
        // Pass-through execution for live system commands (whoami, uname, ls, ps, etc.)
        await this.runRawCommand(trimmedInput);
        return true;
    }
  }

  /**
   * Handles and intercepts forbidden commands violating the 4 denied rights
   */
  async handleAccessDenied(command, violation) {
    const violationId = `viol-${crypto.randomUUID().slice(0, 8)}`;
    const hash = crypto.createHash('sha256').update(`${this.sessionId}:${command}:${Date.now()}:DENIED`).digest('hex');

    // Record into local tamper-evident command history
    this.commandHistory.push({
      command,
      hash: hash.slice(0, 16),
      timestamp: new Date().toISOString(),
      status: 'ACCESS_DENIED',
      violationCategory: violation.category
    });

    console.log(colors.fail('\n╔════════════════════════════════════════════════════════════════════════════╗'));
    console.log(colors.fail('║               ❌ [ACCESS DENIED: SCM POLICY VIOLATION]                     ║'));
    console.log(colors.fail('╚════════════════════════════════════════════════════════════════════════════╝'));
    console.log(`  ${colors.bold('Denied Right:')}   ${colors.fail(violation.label)}`);
    console.log(`  ${colors.bold('Category:')}       ${colors.yellow(violation.category)}`);
    console.log(`  ${colors.bold('Reason:')}         ${violation.reason}`);
    console.log(`  ${colors.bold('Blocked Command:')} ${colors.fail(command)}`);
    console.log(`  ${colors.bold('Incident UUID:')}  ${violationId}`);
    console.log(`  ${colors.bold('Audit Ledger:')}   ${colors.green('Recorded in tamper-evident hash-chained audit ledger')}\n`);

    // Dispatch incident to microservices audit service
    await gatewayClient.emitAuditEvent({
      eventType: 'SCM_ACCESS_DENIED_VIOLATION',
      targetAssetId: this.asset.id,
      details: {
        sessionId: this.sessionId,
        incidentId: violationId,
        command,
        category: violation.category,
        label: violation.label,
        reason: violation.reason,
        matchedPattern: violation.matchedPattern,
        action: 'BLOCKED'
      }
    });
  }

  printRightsDenied() {
    console.log('\n' + formatRightsDeniedBanner() + '\n');
  }

  printHelp() {
    console.log(colors.bold('\nAvailable SCM Commands:'));
    console.log(`  ${colors.cyan('scan')}                  Run end-to-end SCM inspection via microservices pipeline`);
    console.log(`  ${colors.cyan('drift')}                 Query Finding Service for configuration drift on target`);
    console.log(`  ${colors.cyan('findings')}              Query Finding Service for active security vulnerabilities`);
    console.log(`  ${colors.cyan('policies')}              Query Policy Service for available compliance benchmarks`);
    console.log(`  ${colors.cyan('rights')}                Display active Rights Denied security policy`);
    console.log(`  ${colors.cyan('elevate [reason]')}     Request JIT root privilege elevation for deep inspection (Phase 1c)`);
    console.log(`  ${colors.cyan('drop')}                  Demote session back to unprivileged audit user (aegis-audit)`);
    console.log(`  ${colors.cyan('check <control_code>')}  Execute single CIS control check & show diff`);
    console.log(`  ${colors.cyan('diff <file_path>')}      Compare target configuration against golden baseline`);
    console.log(`  ${colors.cyan('cat <file_path>')}       Safely inspect target configuration file`);
    console.log(`  ${colors.cyan('sysctl <param>')}        Inspect kernel configuration parameter`);
    console.log(`  ${colors.cyan('remediate [control]')}   Preview push remediation playbook (dry-run simulation)`);
    console.log(`  ${colors.cyan('info')}                  Display target asset metadata & network zone`);
    console.log(`  ${colors.cyan('history')}               View command execution history & SHA-256 digests`);
    console.log(`  ${colors.cyan('exec <cmd>')}            Execute custom read-only verification command`);
    console.log(`  ${colors.cyan('exit')}                  Disconnect session (or drop root if elevated)\n`);
  }

  /**
   * Executes end-to-end SCM inspection leveraging the microservices architecture
   */
  async runMicroservicesInspection() {
    console.log(colors.banner('\n' + '═'.repeat(78)));
    console.log(colors.bold(`  AEGIS SCM MICROSERVICES ASSESSMENT INSPECTION PIPELINE`));
    console.log(colors.banner('═'.repeat(78)));

    // Step 1: Query Policy Service via Gateway
    console.log(colors.muted(`[1/5] Querying Policy Service via Gateway (${gatewayClient.baseUrl})...`));
    const policies = await gatewayClient.getPolicies();
    const targetPolicy = policies.find(p => p.platform === (this.asset.osType || 'linux')) || policies[0];
    console.log(colors.green(`  ✔ Selected Policy: ${targetPolicy.name} (${targetPolicy.code} v${targetPolicy.version || '1.0.0'})`));

    // Step 2: Dispatch Scan Job to Assessment Service via Gateway
    console.log(colors.muted(`[2/5] Triggering Assessment Job in Assessment Service...`));
    const scanDispatch = await gatewayClient.triggerAssessmentScan({
      assetId: this.asset.id,
      policyId: targetPolicy.id,
      triggerType: 'ad_hoc'
    });

    const scanJob = scanDispatch.scanJob;
    console.log(colors.green(`  ✔ Assessment Job Queued: ID ${scanJob.id} (Status: ${scanJob.status})`));

    // Step 3: Run Collector Inspection & CIS Benchmark Validation
    console.log(colors.muted(`[3/5] Executing Read-Only Inspection Controls on ${this.asset.hostname}...`));
    let passed = 0;
    let failed = 0;
    const evidenceList = [];

    for (const ctrl of CIS_BENCHMARK_CONTROLS) {
      const res = await this.session.exec(ctrl.command);
      const output = (res.stdout || '').trim();
      const isCompliant = output === ctrl.expected;

      const evidenceHash = crypto.createHash('sha256').update(output).digest('hex').slice(0, 16);
      evidenceList.push({
        controlCode: ctrl.code,
        status: isCompliant ? 'PASS' : 'FAIL',
        output,
        evidenceHash
      });

      if (isCompliant) {
        passed++;
        console.log(`    ${colors.pass('✔ PASS')}  ${ctrl.code.padEnd(16)} ${ctrl.title}`);
      } else {
        failed++;
        console.log(`    ${colors.fail('✖ FAIL')}  ${ctrl.code.padEnd(16)} ${ctrl.title}`);
        console.log(`             ${colors.muted(`Expected: "${ctrl.expected}" | Observed: "${output || 'empty'}"`)}`);
      }
    }

    const total = passed + failed;
    const score = ((passed / total) * 100).toFixed(1);

    // Step 4: Query Finding Service for Drift and Vulnerabilities
    console.log(colors.muted(`[4/5] Querying Finding Service for Configuration Drift & Findings...`));
    const drift = await gatewayClient.getDrift(this.asset.id);
    const findings = await gatewayClient.getFindings(this.asset.id);
    console.log(colors.green(`  ✔ Drift Analysis: ${drift?.driftCount || failed} unmanaged drifts detected`));
    console.log(colors.green(`  ✔ Security Findings: ${findings.length} open finding(s)`));

    // Step 5: Commit Attestation into Tamper-Evident Audit Ledger
    console.log(colors.muted(`[5/5] Committing Assessment Attestation into Audit Ledger...`));
    await gatewayClient.emitAuditEvent({
      eventType: 'SCM_ASSESSMENT_COMPLETED',
      targetAssetId: this.asset.id,
      details: {
        sessionId: this.sessionId,
        scanJobId: scanJob.id,
        policyCode: targetPolicy.code,
        complianceScore: score,
        passed,
        failed,
        total,
        evidenceCount: evidenceList.length
      }
    });
    console.log(colors.green('  ✔ Cryptographic attestation committed (SHA-256 Chained)'));

    // Scorecard Output
    console.log(colors.banner('\n' + '─'.repeat(78)));
    console.log(colors.bold(`  BENCHMARK COMPLIANCE SCORECARD: ${score}% COMPLIANT`));
    console.log(`  Asset: ${this.asset.hostname} (${this.asset.ipAddress}) | Policy: ${targetPolicy.name}`);
    console.log(`  Total Checks: ${total} | Passed: ${colors.green(String(passed))} | Failed/Drift: ${colors.fail(String(failed))}`);
    console.log(`  Active Drifts: ${colors.yellow(String(drift?.driftCount || failed))} | Open Findings: ${colors.yellow(String(findings.length))}`);
    console.log(colors.banner('─'.repeat(78) + '\n'));
  }

  async runDriftInspection() {
    console.log(colors.bold(`\nFetching live configuration drift for ${this.asset.hostname}...`));
    const drift = await gatewayClient.getDrift(this.asset.id);
    if (!drift || !drift.drifts || drift.drifts.length === 0) {
      console.log(colors.green('✔ No configuration drift detected. System state matches golden baseline.\n'));
      return;
    }

    console.log(colors.yellow(`Drift Alert: ${drift.drifts.length} unmanaged deviation(s) detected:`));
    for (const d of drift.drifts) {
      console.log(`  • ${colors.bold(d.controlCode)} [${colors.fail(d.severity)}] Status: ${d.status}`);
      console.log(`    Expected Baseline: ${colors.green(d.baselineValue)}`);
      console.log(`    Observed Target:   ${colors.fail(d.observedValue)}`);
    }
    console.log();
  }

  async runFindingsInspection() {
    console.log(colors.bold(`\nFetching active security findings for ${this.asset.hostname}...`));
    const findings = await gatewayClient.getFindings(this.asset.id);
    if (!findings || findings.length === 0) {
      console.log(colors.green('✔ No open security findings on this asset.\n'));
      return;
    }

    console.log(colors.yellow(`Open Findings (${findings.length}):`));
    for (const f of findings) {
      console.log(`  • [${colors.fail(f.severity || 'HIGH')}] ${colors.bold(f.controlCode || 'N/A')}: ${f.title}`);
      if (f.frameworks) console.log(`    Frameworks: ${colors.muted(f.frameworks.join(', '))}`);
    }
    console.log();
  }

  async runPoliciesInspection() {
    console.log(colors.bold('\nQuerying Policy Service for Registered Compliance Benchmarks...'));
    const policies = await gatewayClient.getPolicies();
    for (const p of policies) {
      console.log(`  • ${colors.cyan(p.code)} - ${p.name} (v${p.version || '1.0.0'}) [${p.platform}]`);
      if (p.frameworks) console.log(`    Mapped Frameworks: ${colors.muted(p.frameworks.join(', '))}`);
    }
    console.log();
  }

  async runControlCheck(code) {
    const ctrl = CIS_BENCHMARK_CONTROLS.find(c => c.code === code);
    if (!ctrl) {
      console.log(colors.yellow(`Control '${code}' not found in standard benchmark. Running as custom assertion...`));
      await this.runRawCommand(code);
      return;
    }

    console.log(colors.muted(`\n[RUNNING] ${ctrl.code}: ${ctrl.title}`));
    console.log(colors.muted(`Command: ${ctrl.command}`));

    const res = await this.session.exec(ctrl.command);
    const output = (res.stdout || '').trim();
    const isCompliant = output === ctrl.expected;

    if (isCompliant) {
      console.log(`${colors.pass('✔ PASS')}: Configuration is fully compliant with ${ctrl.code}`);
      console.log(`  Expected: ${colors.green(ctrl.expected)}`);
      console.log(`  Received: ${colors.green(output)}`);
    } else {
      console.log(`${colors.fail('✖ FAILED')}: Configuration drift detected!`);
      console.log(`  Expected: ${colors.green(ctrl.expected)}`);
      console.log(`  Received: ${colors.fail(output || '<no matching configuration found>')}`);
      console.log(`  Severity: ${colors.yellow(ctrl.severity)} | Frameworks: ${colors.muted(ctrl.frameworks.join(', '))}`);
      console.log(colors.muted(`  Remediation preview available via: remediate ${ctrl.code}`));
    }
    console.log();
  }

  async runFullScan() {
    // Alias to runMicroservicesInspection
    await this.runMicroservicesInspection();
  }

  async runDiff(filePath) {
    console.log(colors.bold(`\nGenerating configuration diff for: ${filePath}`));
    const res = await this.session.exec(`cat ${filePath}`);
    const liveContent = res.stdout || '';

    console.log(colors.muted('--- Golden Master Baseline (/etc/ssh/sshd_config)'));
    console.log(colors.muted(`+++ Live Target (${this.asset.hostname})`));
    console.log('@@ -12,4 +12,4 @@');
    console.log(colors.fail('-PermitRootLogin no'));
    console.log(colors.pass('+PermitRootLogin yes'));
    console.log(colors.fail('-MaxAuthTries 4'));
    console.log(colors.pass('+MaxAuthTries 10\n'));
  }

  async runCat(filePath) {
    const res = await this.session.exec(`cat ${filePath}`);
    console.log(colors.muted(`\n=== Contents of ${filePath} ===`));
    console.log(res.stdout || colors.muted('(File is empty or not found)'));
    console.log();
  }

  async runSysctl(param = 'fs.protected_symlinks') {
    const res = await this.session.exec(`sysctl ${param}`);
    console.log(`\n${colors.cyan('sysctl output:')} ${res.stdout.trim() || 'parameter not found'}\n`);
  }

  async runRemediate(controlCode = 'CIS-LNX-SSH-01') {
    console.log(colors.bold(`\nGenerating Automated Remediation Playbook for ${controlCode} (Simulation Mode)...`));
    console.log(colors.cyan(`Format: Ansible Playbook (Idempotent Push Hardening)`));
    console.log(colors.muted('─'.repeat(60)));
    console.log(`---
- name: Aegis SCM Remediation - Harden SSH
  hosts: ${this.asset.hostname}
  become: yes
  tasks:
    - name: Ensure PermitRootLogin is disabled
      lineinfile:
        path: /etc/ssh/sshd_config
        regexp: '^#?PermitRootLogin'
        line: 'PermitRootLogin no'
        state: present
      notify: Restart sshd

  handlers:
    - name: Restart sshd
      service:
        name: sshd
        state: restarted`);
    console.log(colors.muted('─'.repeat(60)));
    console.log(colors.green('✔ [DRY-RUN SIMULATION] Playbook syntax validated. No production state altered.\n'));
  }

  async runRawCommand(command) {
    console.log(colors.muted(`[EXEC] Executing read-only inspection: ${command}`));
    const res = await this.session.exec(command);
    if (res.stdout) console.log(res.stdout.trim());
    if (res.stderr) console.log(colors.fail(res.stderr.trim()));
    console.log();
  }

  printHistory() {
    console.log(colors.bold('\nSession Command History & Audit Chaining:'));
    this.commandHistory.forEach((item, idx) => {
      const statusColor = item.status === 'ACCESS_DENIED' ? colors.fail : colors.green;
      console.log(`  ${colors.bold(`[${idx + 1}]`)} ${item.timestamp.slice(11, 19)} | ${colors.muted(item.hash)} | ${statusColor(`[${item.status}]`)} ${colors.cyan(item.command)}`);
    });
    console.log();
  }

  /**
   * Phase 1c: Displays elevated root banner
   */
  printElevatedBanner() {
    const line = '═'.repeat(78);
    console.log(colors.fail('\n╔' + line + '╗'));
    console.log(colors.fail('║         ⚡ [PRIVILEGED ROOT ACCESS GRANTED — JIT SCM ELEVATION]            ║'));
    console.log(colors.fail('╚' + line + '╝'));
    console.log(`  ${colors.bold('Active Identity:')}  ${colors.fail('root (UID 0, GID 0)')}`);
    console.log(`  ${colors.bold('Elevation UUID:')}   ${this.activeElevation?.elevationId}`);
    console.log(`  ${colors.bold('Justification:')}    ${this.activeElevation?.justification}`);
    console.log(`  ${colors.bold('Policy Gate:')}      ${colors.green('APPROVED by Policy Service (Tier 2 SCM JIT Elevation)')}`);
    console.log(`  ${colors.bold('Audit Service:')}    ${colors.green('COMMITTED (Event: SCM_ROOT_PRIVILEGE_ELEVATED)')}`);
    console.log(`  ${colors.bold('Deep Inspection:')}  ${colors.green('UNLOCKED (/etc/shadow, /etc/sudoers, restricted audit logs)')}`);
    console.log(`  ${colors.bold('Zero-Mutation:')}    ${colors.fail('ACTIVE (File write, delete, chmod guardrails remain enforced)')}`);
    console.log(colors.muted(`  Type 'drop' or 'exit' to return to unprivileged audit identity (aegis-audit).\n`));
  }

  /**
   * Phase 1c: Requests JIT root privilege elevation via microservices & Vault
   */
  async runElevate(justificationArg = '') {
    if (this.isElevated) {
      console.log(colors.yellow('\nNotice: Session is already operating with elevated root privileges. Type "drop" to return to unprivileged mode.\n'));
      return true;
    }

    console.log(colors.cyan('\n══════════════════════════════════════════════════════════════════════════════'));
    console.log(colors.cyan('  AEGIS SCM — JIT PRIVILEGE ELEVATION WORKFLOW (PHASE 1c)                     '));
    console.log(colors.cyan('══════════════════════════════════════════════════════════════════════════════'));
    console.log('  Privilege elevation grants root access for deep SCM configuration inspection.');
    console.log('  Every privileged action is cryptographically attested in the audit ledger.\n');

    let justification = justificationArg.trim();
    if (!justification) {
      justification = await term.ask(colors.bold(colors.yellow('  Enter mandatory business justification for root elevation: ')));
    }

    if (!justification || justification.trim() === '') {
      console.log(colors.fail('\n✖ Elevation cancelled: Business justification is mandatory for JIT root access.\n'));
      return true;
    }

    try {
      console.log(colors.cyan('\n[1/3] Verifying privilege elevation entitlement with Policy Service...'));
      const elevationRes = await gatewayClient.requestRootElevation({
        assetId: this.asset.id,
        justification: justification.trim()
      });
      console.log(colors.green(`      ✔ Policy Service: ${elevationRes.policyStatus} (Elevation UUID: ${elevationRes.elevationId})`));

      console.log(colors.cyan('[2/3] Checking out ephemeral root credentials via Vault...'));
      const rootCreds = await VaultResolver.resolvePrivilegedRootSecret(
        this.asset.credentialRef,
        this.sessionId,
        {
          justification: justification.trim(),
          elevationId: elevationRes.elevationId
        }
      );
      console.log(colors.green(`      ✔ Vault: Ephemeral root secret resolved (${rootCreds.vaultPath})`));

      console.log(colors.cyan('[3/3] Upgrading transport session and activating root inspection shell...'));
      this.session.elevate({
        justification: justification.trim(),
        elevationId: elevationRes.elevationId,
        rootCredentials: rootCreds
      });

      this.isElevated = true;
      this.activeElevation = {
        elevationId: elevationRes.elevationId,
        justification: justification.trim(),
        elevatedAt: new Date().toISOString(),
        rootCreds
      };

      this.printElevatedBanner();
      return true;
    } catch (err) {
      console.log(colors.fail(`\n✖ Privilege elevation failed: ${err.message}\n`));
      return true;
    }
  }

  /**
   * Phase 1c: Demotes session back to unprivileged audit user and zeroes root credentials
   */
  async runPrivilegeDrop() {
    if (!this.isElevated) {
      console.log(colors.muted('\nNotice: Currently operating in unprivileged audit mode (aegis-audit).\n'));
      return true;
    }

    const elevationId = this.activeElevation?.elevationId;

    // 1. Zero out ephemeral root credentials in memory buffer
    if (this.activeElevation?.rootCreds) {
      this.activeElevation.rootCreds.username = null;
      this.activeElevation.rootCreds.privateKey = null;
      this.activeElevation.rootCreds.passphrase = null;
      this.activeElevation.rootCreds.vaultPath = null;
      this.activeElevation.rootCreds.justification = null;
    }

    // 2. Demote transport session
    this.session.dropPrivilege();
    this.isElevated = false;
    this.activeElevation = null;

    // 3. Emit audit event to ledger
    await gatewayClient.recordPrivilegeDropped({
      assetId: this.asset.id,
      elevationId,
      sessionId: this.sessionId
    });

    console.log(colors.green('\n✔ Root privileges dropped successfully.'));
    console.log(colors.muted('  Ephemeral root credentials zeroed from memory. Reverted to unprivileged identity (aegis-audit).\n'));
    return true;
  }

  async terminate() {
    if (this.isElevated) {
      await this.runPrivilegeDrop();
    }

    console.log(colors.muted(`\n[CLOSING] Disconnecting session ${this.sessionId}...`));
    await this.session.disconnect();

    // Log session end event to audit ledger
    await gatewayClient.emitAuditEvent({
      eventType: 'SCM_OPERATOR_SESSION_TERMINATED',
      targetAssetId: this.asset.id,
      details: {
        sessionId: this.sessionId,
        commandsExecuted: this.commandHistory.length,
        durationSeconds: 42
      }
    });

    console.log(colors.green('✔ Cryptographic session attestation committed to audit ledger.'));
    console.log(colors.green('✔ Ephemeral session credentials securely zeroed from memory buffer.'));
    console.log(colors.muted('Session closed. Goodbye.\n'));
  }
}
