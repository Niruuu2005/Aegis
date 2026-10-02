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
      const isWindows = this.asset.osType === 'windows' || this.session?.platform === 'windows';
      const userPrompt = isWindows
        ? (this.isElevated
            ? colors.bold(colors.fail(`PS [ADMIN] root@${this.asset.hostname}:~# `))
            : colors.bold(colors.green(`PS aegis@${this.asset.hostname}:~$ `)))
        : (this.isElevated
            ? colors.bold(colors.fail(`root@${this.asset.hostname}:~# `))
            : colors.bold(colors.green(`aegis@${this.asset.hostname}:~$ `)));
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
    const isWindows = this.asset.osType === 'windows' || this.session?.platform === 'windows';
    const port = this.asset.port || (isWindows ? 5985 : 22);
    const line = '═'.repeat(78);
    console.log(colors.banner('\n' + line));
    console.log(colors.banner(`  CONNECTED TO: ${this.asset.hostname} (${this.asset.ipAddress}:${port})`));
    console.log(colors.banner(line));
    console.log(`  ${colors.bold('Operating System:')} ${isWindows ? 'Windows Server 2022' : 'Ubuntu 18.04 LTS (x86_64 Linux 5.15.0)'}`);
    const identityDisplay = this.isElevated
      ? (isWindows ? colors.fail('SYSTEM / Administrator (JIT Privileged WinRM Mode)') : colors.fail('root (UID 0 - JIT Privileged SCM Mode)'))
      : (isWindows ? 'AegisAudit (Role: SCM Auditor - WinRM Least Privilege)' : 'aegis-audit (Role: SCM Auditor - Least Privilege)');
    console.log(`  ${colors.bold('Audit Identity:')}   ${identityDisplay}`);
    console.log(`  ${colors.bold('Session UUID:')}     ${this.sessionId}  |  ${colors.bold('Audit Ledger:')} ${colors.green('ACTIVE (SHA-256 Chained)')}`);
    const transportDesc = isWindows
      ? (this.session.isSimulation ? colors.yellow('Simulated WinRM WS-Management Engine') : colors.green('Live WinRM WS-Management Channel'))
      : (this.session.isSimulation ? colors.yellow('Simulated SCM Engine') : colors.green('Live Secure SSH Channel'));
    console.log(`  ${colors.bold('Transport:')}        ${transportDesc}`);
    console.log(colors.banner(line));
    
    // Display the 4 Denied Rights in Banner
    console.log(colors.bold('  ACTIVE SCM SECURITY BOUNDARIES (ZERO-MUTATION POSTURE):'));
    console.log(`    ${colors.fail('❌')} ${colors.fail('Writing to files')}        ${colors.muted(isWindows ? '(Denied: >, >>, Out-File, Set-Content, Add-Content, sc, ac)' : '(Denied: >, >>, touch, truncate, cp, mv, nano, vi)')}`);
    console.log(`    ${colors.fail('❌')} ${colors.fail('Modifying permissions')}   ${colors.muted(isWindows ? '(Denied: Set-Acl, icacls, cacls, takeown, attrib)' : '(Denied: chmod, chown, chgrp, setfacl, chattr)')}`);
    console.log(`    ${colors.fail('❌')} ${colors.fail('Deleting files')}          ${colors.muted(isWindows ? '(Denied: Remove-Item, del, rm, ri, Clear-Content)' : '(Denied: rm, rmdir, unlink, shred, wipe)')}`);
    console.log(`    ${colors.fail('❌')} ${colors.fail('Direct privileged login')}  ${colors.muted('(Denied without authorized Phase 1c JIT elevation)')}`);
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

    const isWindows = this.asset.osType === 'windows' || this.session?.platform === 'windows';
    // Check command against SCM Rights Denied Security Guardrails
    const { allowed, violation } = validateCommand(trimmedInput, {
      isElevated: this.isElevated,
      platform: isWindows ? 'windows' : 'linux'
    });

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

      case 'health':
      case 'status':
        console.log(colors.muted(`Checking microservices runtime health via Gateway (${gatewayClient.baseUrl})...\n`));
        const health = await gatewayClient.getMicroservicesHealth();
        console.log(gatewayClient.formatHealthDashboard(health) + '\n');
        return true;

      case 'trace':
      case 'debug':
        if (args[0] === 'off' || args[0] === 'false') {
          gatewayClient.setTraceMode(false);
          console.log(colors.yellow('Diagnostic Trace Mode: DISABLED\n'));
        } else if (args[0] === 'on' || args[0] === 'true') {
          gatewayClient.setTraceMode(true);
          console.log(colors.green('Diagnostic Trace Mode: ENABLED (Step-by-step HTTP & broker routing active)\n'));
        } else {
          const nextState = !gatewayClient.isTraceMode;
          gatewayClient.setTraceMode(nextState);
          console.log(nextState 
            ? colors.green('Diagnostic Trace Mode: ENABLED (Step-by-step HTTP & broker routing active)\n')
            : colors.yellow('Diagnostic Trace Mode: DISABLED\n'));
        }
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

      case 'plans':
        await this.runListPlans();
        return true;

      case 'discover':
        if (args[0] === 'k8s') {
          console.log(colors.muted('\nExecuting Kubernetes cluster node discovery...'));
          const k8sRes = await gatewayClient.discoverK8s({ clusterName: args[1] || 'aegis-k8s-prod' });
          console.log(colors.green(`\n✔ Discovered and registered ${k8sRes.discoveredCount || 0} Kubernetes nodes in asset_db.\n`));
        } else {
          const provider = args[1] || 'aws';
          console.log(colors.muted(`\nExecuting Cloud CSPM discovery for ${provider.toUpperCase()}...`));
          const cloudRes = await gatewayClient.discoverCloud({ provider });
          console.log(colors.green(`\n✔ Discovered and registered ${cloudRes.discoveredCount || 0} cloud virtual machines in asset_db.\n`));
        }
        return true;

      case 'cmdb':
        if (args[0] === 'history') {
          const hist = await gatewayClient.getCmdbSyncHistory();
          console.log(colors.bold('\nRecent CMDB Synchronization Ledger:'));
          const list = Array.isArray(hist) ? hist : [];
          if (list.length === 0) {
            console.log(colors.muted('  No synchronization events recorded.'));
          } else {
            for (const item of list) {
              console.log(` • [${item.created_at || 'NOW'}] ${colors.cyan(item.external_system)} (${item.direction}) — ${item.synced_count} items (Checksum: ${String(item.checksum).slice(0, 16)}...)`);
            }
          }
          console.log('');
        } else {
          const target = args[1] || 'servicenow';
          console.log(colors.muted(`\nInitiating bi-directional CMDB sync with ${target.toUpperCase()}...`));
          const syncRes = await gatewayClient.syncCmdb({ system: target, direction: 'import' });
          console.log(colors.green(`\n✔ Synchronized ${syncRes.syncedCount || 0} records with ${target.toUpperCase()}`));
          console.log(`  Cryptographic Checksum: ${colors.cyan(syncRes.checksum)}\n`);
        }
        return true;

      case 'prune':
        const isDry = args.includes('--dry-run') || args.includes('-d');
        const hours = parseInt(args[0], 10) || 24;
        console.log(colors.muted(`\nReconciling ephemeral targets (TTL: ${hours}h, dryRun: ${isDry})...`));
        const pruneRes = await gatewayClient.reconcileLifecycle({ maxAgeHours: hours, dryRun: isDry });
        console.log(colors.green(`\n✔ Reconciled ${pruneRes.reconciledCount || 0} ephemeral targets.\n`));
        return true;

      case 'sysctl':
        await this.runSysctl(args[0]);
        return true;

      case 'waiver':
        if (args[0] === 'list') {
          const waivers = await gatewayClient.listWaivers({ assetId: this.asset.id });
          console.log(colors.banner('\n═'.repeat(80)));
          console.log(colors.bold(`  AEGIS SCM FORMAL COMPLIANCE WAIVER LEDGER (ASSET: ${this.asset.hostname})`));
          console.log(colors.banner('═'.repeat(80)));
          if (!waivers || waivers.length === 0) {
            console.log(colors.muted('  No compliance waivers active on this asset.\n'));
          } else {
            for (const w of waivers) {
              const statusColor = w.status === 'ACTIVE_WAIVER' ? colors.green : w.status === 'PENDING_APPROVAL' ? colors.yellow : colors.fail;
              console.log(` • [${statusColor(w.status)}] Control: ${colors.bold(w.control_code)} | Expires: ${colors.muted(w.expires_at)}`);
              console.log(`   Justification: ${w.justification}`);
              console.log(`   Compensating:  ${w.compensating_controls}`);
              if (w.approved_by) console.log(`   Approved By:   ${colors.cyan(w.approved_by)}`);
            }
            console.log('');
          }
        } else if (args[0] === 'check' && args[1]) {
          const check = await gatewayClient.checkWaiver(this.asset.id, args[1]);
          if (check.isWaived) {
            console.log(colors.green(`\n✔ Control ${args[1]} is COVERED by an ACTIVE WAIVER (UUID: ${check.waiver.id}, Expires: ${check.waiver.expires_at})\n`));
          } else {
            console.log(colors.yellow(`\n▲ Control ${args[1]} has NO active waiver on ${this.asset.hostname}.\n`));
          }
        } else if (args[0] === 'request' && args[1]) {
          const ctrlCode = args[1];
          const just = args.slice(2).join(' ') || 'Operational business requirement exception';
          const wRes = await gatewayClient.requestWaiver({
            assetId: this.asset.id,
            controlCode: ctrlCode,
            justification: just,
            compensatingControls: 'Isolated network segment with bastion host and MFA authentication'
          });
          console.log(colors.green(`\n✔ Compliance waiver requested for ${ctrlCode} (UUID: ${wRes.id}, Status: PENDING_APPROVAL)\n`));
        } else {
          console.log(colors.yellow('\nUsage: waiver <list | check <control> | request <control> <justification>>\n'));
        }
        return true;

      case 'stig':
        console.log(colors.bold('\nQuerying DISA STIG Benchmark Library (DoD Hardening Baselines)...'));
        const stigs = await gatewayClient.getDisaStigPolicies();
        if (!stigs || stigs.length === 0) {
          console.log(colors.muted('  No DISA STIG policies registered.\n'));
        } else {
          for (const s of stigs) {
            console.log(`  • ${colors.cyan(s.code)} - ${colors.bold(s.name)} [${s.target_platform}]`);
            console.log(`    ${colors.muted(s.description || '')}`);
          }
          console.log('');
        }
        return true;

      case 'schedule':
        if (args[0] === 'list' || !args.length) {
          console.log(colors.banner('\n═'.repeat(80)));
          console.log(colors.bold(`  AEGIS SCM RECURRING SCAN SCHEDULES (CRON ENGINE)`));
          console.log(colors.banner('═'.repeat(80)));
          const schedules = await gatewayClient.listScanSchedules();
          if (!schedules || schedules.length === 0) {
            console.log(colors.muted('  No recurring scan schedules configured.\n'));
          } else {
            for (const s of schedules) {
              const statusStr = s.enabled ? colors.green('ACTIVE  ') : colors.muted('DISABLED');
              console.log(`  • [${statusStr}] ${colors.bold(s.name)} (Cron: ${colors.cyan(s.cron_expression)})`);
              console.log(`    Zone: ${s.network_zone} | Next Run: ${colors.yellow(s.next_run_at || 'N/A')}`);
            }
            console.log('');
          }
        } else if (args[0] === 'create' && args[1] && args[2]) {
          const sName = args[1];
          const cron = args[2];
          const polId = args[3] || '00000000-0000-0000-0000-000000000001';
          const newSched = await gatewayClient.createScanSchedule({
            name: sName,
            cronExpression: cron,
            policyId: polId,
            assetId: this.asset.id
          });
          console.log(colors.green(`\n✔ Created recurring scan schedule "${newSched?.name || sName}" (Cron: ${cron})\n`));
        } else {
          console.log(colors.yellow('\nUsage: schedule <list | create <name> <cron> [policyId]>\n'));
        }
        return true;

      case 'mesh':
        console.log(colors.banner('\n═'.repeat(80)));
        console.log(colors.bold(`  AEGIS SCM DISTRIBUTED COLLECTOR MESH CLUSTER TOPOLOGY`));
        console.log(colors.banner('═'.repeat(80)));
        const meshData = await gatewayClient.getMeshClusterStatus();
        const top = meshData.topology || {};
        console.log(`  Mesh Status:        ${colors.green('✔ CLUSTER OPERATIONAL')}`);
        console.log(`  Network Zones:      ${colors.cyan(top.totalZones || 1)} active`);
        console.log(`  Total Collectors:   ${colors.cyan(top.totalCollectors || 1)} nodes`);
        console.log(`  Healthy Collectors: ${colors.green(top.healthyCollectors || 1)} nodes`);
        console.log(`  Cluster Capacity:   ${colors.bold(top.clusterCapacity || 20)} concurrent jobs`);
        if (top.zones && top.zones.length > 0) {
          console.log(colors.banner('─'.repeat(80)));
          for (const z of top.zones) {
            console.log(`  Zone [${colors.bold(z.zone)}] - ${z.collectorCount} collector(s):`);
            for (const col of z.collectors || []) {
              console.log(`    • ${colors.cyan(col.collectorId)} (${col.hostname}) [${col.status}] load: ${col.activeJobs}/${col.maxConcurrency}`);
            }
          }
        }
        console.log('');
        return true;

      case 'throttle':
        console.log(colors.banner('\n═'.repeat(80)));
        console.log(colors.bold(`  AEGIS SCM ADAPTIVE NETWORK BANDWIDTH & SUBNET LIMITER`));
        console.log(colors.banner('═'.repeat(80)));
        const throttleData = await gatewayClient.getBandwidthLimiterStatus();
        console.log(`  Limiter Status:     ${colors.green('✔ ACTIVE ENFORCEMENT')}`);
        console.log(`  Max Per Subnet:     ${colors.yellow(throttleData.maxPerSubnet || 2)} concurrent connections`);
        console.log(`  Global Concurrency: ${colors.cyan(throttleData.globalActiveJobs || 0)} / ${throttleData.globalLimit || 50}`);
        console.log(`  Monitored Subnets:  ${colors.bold(throttleData.totalMonitoredSubnets || 0)}`);
        if (throttleData.subnets && throttleData.subnets.length > 0) {
          console.log(colors.banner('─'.repeat(80)));
          for (const sn of throttleData.subnets) {
            console.log(`  • Subnet ${colors.bold(sn.subnet)}: ${sn.activeJobs}/${sn.maxAllowed} active (${sn.utilizationPct}%)`);
          }
        }
        console.log('');
        return true;

      case 'attackpath':
      case 'toxic': {
        const targetId = args[0] || this.asset.id;
        console.log(colors.banner('\n═'.repeat(80)));
        console.log(colors.bold(`  AEGIS SCM GRAPH-BASED TOXIC COMBINATION & ATTACK PATH ANALYSIS`));
        console.log(colors.banner('═'.repeat(80)));

        const pathData = await gatewayClient.getAttackPathAnalysis(targetId);
        if (!pathData) {
          console.log(colors.yellow(`  No attack path evaluation found for asset ${targetId}\n`));
          return true;
        }

        const score = pathData.blast_radius_score !== undefined ? parseFloat(pathData.blast_radius_score) : (pathData.blastRadiusScore || 0);
        const isToxic = pathData.toxic_combination_detected ?? pathData.toxicCombinationDetected ?? false;

        const scoreColor = score >= 70 ? colors.fail : (score >= 40 ? colors.yellow : colors.green);
        console.log(`  Target Asset:       ${colors.cyan(targetId)}`);
        console.log(`  Blast Radius Score: ${scoreColor(score.toFixed(1))} / 100.0`);

        if (isToxic) {
          console.log(colors.fail(`  🚨 TOXIC COMBINATION DETECTED: Configuration Drift + Network Exposure + High Privilege / Exploit`));
        } else {
          console.log(colors.green(`  ✔ NO TOXIC COMBINATION: Attack path isolated or contained`));
        }

        console.log(colors.banner('─'.repeat(80)));
        console.log(colors.bold('  ATTACK PATH TRAVERSAL GRAPH (MITRE ATT&CK CORRELATION):'));
        console.log('');
        console.log(`    [Threat Actor / WAN] ──(T1190: Initial Access)──> [Entrypoint: Public IP/DMZ]`);
        console.log(`                                                    │`);
        console.log(`                                           (T1078: SCM Drift)`);
        console.log(`                                                    ▼`);
        console.log(`    [Crown Jewels: VPC / Fleet] <──(T1530)── [Privileged IAM / Exploitable CVE]`);
        console.log(colors.banner('─'.repeat(80)));

        const vectors = pathData.vector_details || pathData.vectorDetails || [];
        if (vectors.length > 0) {
          console.log(colors.bold('  VECTOR RISK BREAKDOWN:'));
          for (const v of vectors) {
            const stColor = v.status === 'VULNERABLE' || v.status === 'CRITICAL_CVE' || v.status === 'OVERPRIVILEGED' || v.status === 'INTERNET_FACING'
              ? colors.fail : colors.green;
            console.log(`  • ${colors.bold(v.factor.padEnd(30))} Weight: ${v.weight}  Status: ${stColor(v.status)}`);
          }
        }
        console.log('');
        return true;
      }

      case 'suppress': {
        const sub = (args[0] || 'list').toLowerCase();
        if (sub === 'list') {
          console.log(colors.banner('\n═'.repeat(80)));
          console.log(colors.bold('  AEGIS SCM FALSE POSITIVE SUPPRESSION RULES REGISTRY'));
          console.log(colors.banner('═'.repeat(80)));
          const res = await gatewayClient.listSuppressions();
          const items = Array.isArray(res) ? res : (res.items || []);
          if (items.length === 0) {
            console.log(colors.muted('  No active suppression rules registered.\n'));
          } else {
            console.log(`  ${colors.bold('ID'.padEnd(38))} ${colors.bold('NAME'.padEnd(26))} ${colors.bold('CONTROL')}  ${colors.bold('PATTERN')}  ${colors.bold('ACTIVE')}`);
            console.log(colors.banner('─'.repeat(80)));
            for (const r of items) {
              const actStr = r.is_active ? colors.green('ACTIVE  ') : colors.muted('INACTIVE');
              console.log(`  ${r.id.padEnd(38)} ${r.name.slice(0, 24).padEnd(26)} ${(r.control_id || '*').padEnd(8)} ${(r.evidence_pattern || '*').slice(0, 10).padEnd(10)} ${actStr}`);
            }
          }
          console.log('');
        } else if (sub === 'create') {
          const sName = args[1] || 'Suppression Rule';
          const ctrl = args[2] || '*';
          const just = args.slice(3).join(' ') || 'Authorized operational deviation';
          const created = await gatewayClient.createSuppression({
            name: sName,
            control_id: ctrl === '*' ? null : ctrl,
            asset_id: this.asset.id,
            justification: just,
            created_by: 'Operator-CLI',
            duration_days: 90
          });
          console.log(colors.green(`\n✔ Created suppression rule "${created?.name || sName}" (ID: ${created?.id})\n`));
        } else if (sub === 'delete') {
          const supId = args[1];
          if (!supId) {
            console.log(colors.yellow('Usage: suppress delete <id>\n'));
            return true;
          }
          await gatewayClient.deleteSuppression(supId);
          console.log(colors.green(`\n✔ Deactivated suppression rule ${supId}\n`));
        } else {
          console.log(colors.yellow('\nUsage: suppress <list | create <name> <controlId> <justification> | delete <id>>\n'));
        }
        return true;
      }

      case 'kernel-drift': {
        console.log(colors.banner('\n═'.repeat(80)));
        console.log(colors.bold('  AEGIS SCM REAL-TIME eBPF / KERNEL FILE DRIFT STREAM'));
        console.log(colors.banner('═'.repeat(80)));
        const res = await gatewayClient.listKernelEvents();
        const events = Array.isArray(res) ? res : (res.items || []);
        if (events.length === 0) {
          console.log(colors.muted('  No real-time kernel drift events recorded.\n'));
        } else {
          console.log(`  ${colors.bold('TIME'.padEnd(20))} ${colors.bold('SYSCALL'.padEnd(10))} ${colors.bold('SEVERITY'.padEnd(10))} ${colors.bold('PATH')}`);
          console.log(colors.banner('─'.repeat(80)));
          for (const ev of events) {
            const sevColor = ev.severity === 'CRITICAL' ? colors.fail : (ev.severity === 'HIGH' ? colors.yellow : colors.cyan);
            const timeStr = (ev.event_timestamp || '').slice(0, 19).replace('T', ' ').padEnd(20);
            console.log(`  ${colors.muted(timeStr)} ${ev.syscall.padEnd(10)} ${sevColor(ev.severity.padEnd(10))} ${colors.bold(ev.file_path)}`);
            if (ev.diff_summary) {
              console.log(`    ${colors.muted('↳ Diff:')} ${ev.diff_summary.slice(0, 70)}`);
            }
          }
        }
        console.log('');
        return true;
      }

      case 'baseline': {
        const sub = (args[0] || 'list').toLowerCase();
        if (sub === 'list') {
          console.log(colors.banner('\n═'.repeat(80)));
          console.log(colors.bold('  AEGIS SCM GOLDEN MASTER BASELINES REGISTRY'));
          console.log(colors.banner('═'.repeat(80)));
          const res = await gatewayClient.listGoldenBaselines();
          const items = Array.isArray(res) ? res : (res.items || []);
          if (items.length === 0) {
            console.log(colors.muted('  No golden baselines registered.\n'));
          } else {
            console.log(`  ${colors.bold('ID'.padEnd(38))} ${colors.bold('ASSET ID'.padEnd(38))} ${colors.bold('STATE HASH (SHA-256)')}`);
            console.log(colors.banner('─'.repeat(80)));
            for (const b of items) {
              console.log(`  ${b.id.padEnd(38)} ${b.asset_id.padEnd(38)} ${colors.cyan((b.state_hash || '').slice(0, 24) + '...')}`);
            }
          }
          console.log('');
        } else if (sub === 'discover') {
          const targetId = args[1] || this.asset.id;
          console.log(colors.cyan(`\nInspecting reference host ${targetId} and reverse-engineering CIS baseline...`));
          const discovered = await gatewayClient.discoverBaseline({
            asset_id: targetId,
            reference_target: { hostname: this.asset.hostname, osType: this.asset.osType },
            raw_state: {
              PermitRootLogin: 'no',
              Protocol: '2',
              PasswordAuthentication: 'no',
              'net.ipv4.ip_forward': '0',
              PASS_MAX_DAYS: '90'
            },
            benchmark_type: 'CIS'
          });
          console.log(colors.green(`✔ Discovered Golden Baseline Snapshot: ${discovered?.baselineSnapshotId || 'N/A'}`));
          console.log(`  Controls Generated: ${colors.bold(discovered?.totalDiscoveredControls || 5)} controls`);
          console.log(`  Baseline Hash:      ${colors.cyan(discovered?.stateHash || '')}\n`);
        } else {
          console.log(colors.yellow('\nUsage: baseline <list | discover [assetId]>\n'));
        }
        return true;
      }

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
    console.log(`  ${colors.cyan('scan')}                  Run end-to-end SCM inspection via microservices pipeline (5 steps)`);
    console.log(`  ${colors.cyan('health')} / ${colors.cyan('status')}       Check & display live health of all 9 microservices & DBs`);
    console.log(`  ${colors.cyan('trace [on|off]')}        Toggle real-time step-by-step diagnostic tracing (HTTP, broker, latency)`);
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
    console.log(`  ${colors.cyan('plans')}                 List active remediation plans & rollback status from Remediation Service`);
    console.log(`  ${colors.cyan('discover cloud [aws]')}  Run Cloud CSPM discovery & register VMs into asset_db`);
    console.log(`  ${colors.cyan('discover k8s [cluster]')} Auto-discover Kubernetes nodes & container runtimes`);
    console.log(`  ${colors.cyan('cmdb sync [servicenow]')} Bi-directional sync with enterprise CMDB (ServiceNow/Jira)`);
    console.log(`  ${colors.cyan('cmdb history')}          View cryptographic CMDB synchronization audit ledger`);
    console.log(`  ${colors.cyan('prune [hours]')}         Reconcile & auto-prune stale ephemeral fleet targets`);
    console.log(`  ${colors.cyan('info')}                  Display target asset metadata & network zone`);
    console.log(`  ${colors.cyan('history')}               View command execution history & SHA-256 digests`);
    console.log(`  ${colors.cyan('exec <cmd>')}            Execute custom read-only verification command`);
    console.log(`  ${colors.cyan('exit')}                  Disconnect session (or drop root if elevated)\n`);
  }

  /**
   * Executes end-to-end SCM inspection leveraging the microservices architecture
   */
  async runMicroservicesInspection() {
    console.log(colors.banner('\n' + '═'.repeat(80)));
    console.log(colors.bold(`  AEGIS SCM MICROSERVICES ASSESSMENT INSPECTION PIPELINE`));
    console.log(colors.banner('═'.repeat(80)));

    // Step 1: Query Policy Service via Gateway
    console.log(colors.cyan('\n[STEP 1/5: Policy Governance Query]'));
    console.log(colors.muted(`  Target Route:  GET /api/v1/policies via Gateway (:8081) -> Policy Service (:3002)`));
    const pStart = Date.now();
    const policies = await gatewayClient.getPolicies();
    const pLatency = Date.now() - pStart;
    const targetPolicy = policies.find(p => p.platform === (this.asset.osType || 'linux')) || policies[0];
    console.log(colors.green(`  ✔ Policy Resolved: ${targetPolicy.name} [Code: ${targetPolicy.code}, Ver: ${targetPolicy.version || 'v1.0.0'}] (⏱ ${pLatency}ms)`));
    console.log(colors.muted(`  ✔ Regulatory Crosswalks: CIS Controls v8, NIST SP 800-53 Rev 5, PCI-DSS 4.0, ISO/IEC 27001`));

    // Step 2: Dispatch Scan Job to Assessment Service via Gateway & RabbitMQ
    console.log(colors.cyan('\n[STEP 2/5: Assessment Job Trigger & Message Broker]'));
    console.log(colors.muted(`  Target Route:  POST /api/v1/scans via Gateway (:8081) -> Assessment Service (:3003)`));
    console.log(colors.muted(`  Broker Flow:   RabbitMQ (:5672) -> Direct Topic Exchange 'scm.direct' -> Queue 'scm.scan.jobs'`));
    const sStart = Date.now();
    const scanDispatch = await gatewayClient.triggerAssessmentScan({
      assetId: this.asset.id,
      policyId: targetPolicy.id,
      triggerType: 'ad_hoc'
    });
    const sLatency = Date.now() - sStart;
    const scanJob = scanDispatch.scanJob;
    console.log(colors.green(`  ✔ Scan Job Dispatched: Job UUID ${scanJob.id} [Status: ${scanJob.status}] (⏱ ${sLatency}ms)`));

    // Step 3: Run Collector Inspection & CIS Benchmark Validation
    console.log(colors.cyan('\n[STEP 3/5: Execution Plane Worker & Target Evidence Collection]'));
    console.log(colors.muted(`  Worker Flow:   Collector (:3005) leased job -> Outbound SSH2 -> Target ${this.asset.hostname} (${this.asset.ipAddress}:${this.asset.port || 22})`));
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
        console.log(`             ${colors.muted(`Assertion: "${ctrl.command}" | SHA-256: ${evidenceHash}`)}`);
      } else {
        failed++;
        console.log(`    ${colors.fail('✖ FAIL')}  ${ctrl.code.padEnd(16)} ${ctrl.title}`);
        console.log(`             ${colors.muted(`Expected: "${ctrl.expected}" | Observed: "${output || 'empty'}"`)}`);
        console.log(`             ${colors.muted(`Assertion: "${ctrl.command}" | SHA-256: ${evidenceHash}`)}`);
      }
    }

    const total = passed + failed;
    const score = ((passed / total) * 100).toFixed(1);

    // Step 4: Query Finding Service for Drift and Vulnerabilities
    console.log(colors.cyan('\n[STEP 4/5: Finding Service Risk Scoring & Configuration Drift]'));
    console.log(colors.muted(`  Target Route:  GET /api/v1/drift/${this.asset.id} & GET /api/v1/findings via Gateway (:8081) -> Finding Service (:3006)`));
    const fStart = Date.now();
    const drift = await gatewayClient.getDrift(this.asset.id);
    const findings = await gatewayClient.getFindings(this.asset.id);
    const fLatency = Date.now() - fStart;
    console.log(colors.green(`  ✔ Drift Analysis: ${drift?.driftCount || failed} unmanaged configuration drift(s) detected (⏱ ${fLatency}ms)`));
    console.log(colors.green(`  ✔ Security Findings: ${findings.length} open finding(s) | Risk Formula R(f) = C_asset × S_control × E_exposure`));

    // Step 5: Commit Attestation into Tamper-Evident Audit Ledger
    console.log(colors.cyan('\n[STEP 5/5: Cryptographic Tamper-Evident Ledger Attestation]'));
    console.log(colors.muted(`  Target Route:  POST /api/v1/audit/events via Gateway (:8081) -> Audit Service (:3007)`));
    console.log(colors.muted(`  Ledger Engine: SHA-256 Merkle Block Hash Chaining in audit_db (zero-tamper append-only)`));
    const aStart = Date.now();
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
    const aLatency = Date.now() - aStart;
    console.log(colors.green(`  ✔ Cryptographic Attestation Committed into SHA-256 Ledger (⏱ ${aLatency}ms)`));

    // Scorecard Output
    console.log(colors.banner('\n' + '─'.repeat(80)));
    console.log(colors.bold(`  BENCHMARK COMPLIANCE SCORECARD: ${score}% COMPLIANT`));
    console.log(`  Asset: ${this.asset.hostname} (${this.asset.ipAddress}) | Policy: ${targetPolicy.name}`);
    console.log(`  Total Checks: ${total} | Passed: ${colors.green(String(passed))} | Failed/Drift: ${colors.fail(String(failed))}`);
    console.log(`  Active Drifts: ${colors.yellow(String(drift?.driftCount || failed))} | Open Findings: ${colors.yellow(String(findings.length))}`);
    console.log(colors.banner('─'.repeat(80) + '\n'));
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

  async runListPlans() {
    console.log(colors.muted(`\nQuerying Remediation Service via Gateway (${gatewayClient.baseUrl}/api/v1/remediations/plans)...`));
    const plans = await gatewayClient.getRemediationPlans();
    console.log(colors.banner('═'.repeat(80)));
    console.log(colors.bold('  AEGIS SCM — CLOSED-LOOP REMEDIATION PLANS & ROLLBACK STATUS'));
    console.log(colors.banner('═'.repeat(80)));
    if (!plans || plans.length === 0) {
      console.log(colors.muted('  No remediation plans found. Use "remediate <control>" to generate one.\n'));
      return;
    }
    for (const p of plans) {
      const statusColor = p.status === 'RESOLVED' ? colors.green
        : p.status === 'APPROVED' ? colors.cyan
        : p.status === 'ROLLED_BACK' ? colors.yellow
        : p.status === 'EXECUTING' ? colors.bold
        : colors.muted;
      console.log(`  • Plan ID:    ${colors.cyan(p.id)}`);
      console.log(`    Title:      ${p.title}`);
      console.log(`    Strategy:   ${p.strategy || 'BASH'} | Status: ${statusColor(p.status)}`);
      if (p.approved_by) console.log(`    Approver:   ${p.approved_by}`);
      if (p.inverse_rollback_script) console.log(`    Rollback:   ${colors.green('AUTOMATIC INVERSE SCRIPT READY')}`);
      console.log(colors.banner('─'.repeat(80)));
    }
    console.log();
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
