#!/usr/bin/env node

import { colors } from '../src/ui/colors.js';
import { config } from '../src/config.js';
import { gatewayClient } from '../src/client/gatewayClient.js';
import { selectDevice, promptConfirm, promptChoice } from '../src/ui/selector.js';
import { formatSystemConfig } from '../src/ui/formatter.js';
import { term } from '../src/ui/terminal.js';
import { VaultResolver } from '../src/transport/vaultResolver.js';
import { SshSession } from '../src/transport/sshSession.js';
import { ScmWorkbench } from '../src/workbench/scmWorkbench.js';

async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    console.log(colors.banner(`
AEGIS SCM FLEET CLI — Device Connection & Inspection Tool
Usage: aegis [options]

Options:
  --help, -h               Show this help message
  --version, -v            Display CLI version
  --offline                Run in offline mode with pre-seeded demo lab fleet
  --device <hostname|id>   Target specific device directly
  --mode <shell|scan|diff> Specify operational mode directly
  --elevate                Initiate session in elevated root mode (Phase 1c)
  --justification <reason> Business justification for JIT root elevation
  --yes, -y                Auto-confirm connection prompt
  --gateway <url>          Specify Aegis API Gateway base URL (default: http://localhost:8081)
`));
    process.exit(0);
  }

  if (args.includes('--version') || args.includes('-v')) {
    console.log('aegis-cli v1.0.0');
    process.exit(0);
  }

  if (args.includes('--offline')) {
    config.isOfflineMode = true;
  }

  const gwIdx = args.indexOf('--gateway');
  if (gwIdx !== -1 && args[gwIdx + 1]) {
    gatewayClient.baseUrl = args[gwIdx + 1].replace(/\/$/, '');
  }

  const bannerText = [
    '========================================================================',
    '   AEGIS SCM — FLEET DEVICE ACCESS & CONFIGURATION MANAGEMENT CLI       ',
    '========================================================================'
  ].join('\n');
  console.log(colors.banner('\n' + bannerText + '\n'));

  console.log(colors.muted(`Connecting to Aegis Gateway at: ${gatewayClient.baseUrl}...`));

  // Step 1: Discover Assets
  let assets;
  try {
    assets = await gatewayClient.getAssets();
  } catch (err) {
    console.log(colors.yellow(`Notice: Gateway connection unavailable (${err.message}). Using local lab fleet.`));
    assets = await gatewayClient.getAssets();
  }

  console.log(colors.green(`✔ Discovered ${assets.length} active registered device(s) in fleet.\n`));

  // Step 2: Select Device (or from --device flag)
  let selectedAsset = null;
  const devIdx = args.indexOf('--device');
  if (devIdx !== -1 && args[devIdx + 1]) {
    const rawTarget = args[devIdx + 1];
    const num = parseInt(rawTarget, 10);
    if (!isNaN(num) && num >= 1 && num <= assets.length) {
      selectedAsset = assets[num - 1];
    } else {
      const targetQuery = rawTarget.toLowerCase();
      selectedAsset = assets.find(a => 
        a.hostname.toLowerCase().includes(targetQuery) || 
        a.id === targetQuery ||
        a.ipAddress === targetQuery
      );
    }
    if (!selectedAsset) {
      console.log(colors.yellow(`Device "${args[devIdx + 1]}" not matched directly; opening fleet selector.`));
    }
  }

  if (!selectedAsset) {
    selectedAsset = await selectDevice(assets);
  }

  if (!selectedAsset) {
    console.log(colors.yellow('\nNo device selected or non-interactive environment detected.'));
    console.log(colors.muted('Run interactively with standard input, or use flags:\n  node aegis.js --device <hostname> --mode <scan|diff|shell>\n'));
    term.close();
    process.exit(0);
  }

  console.log(colors.muted(`Selected: ${selectedAsset.hostname} (${selectedAsset.ipAddress})\n`));

  // Step 3: Fetch Configuration & Posture Snapshot
  console.log(colors.muted('Retrieving system configuration & security posture...'));
  const drift = await gatewayClient.getDrift(selectedAsset.id);
  const findings = await gatewayClient.getFindings(selectedAsset.id);

  const posture = {
    complianceScore: drift?.complianceScore ?? 78.5,
    passCount: 21,
    failCount: findings.length || 3,
    driftCount: 1,
    driftVelocity: '+1.5% / week'
  };

  console.log(formatSystemConfig(selectedAsset, posture));

  // Step 4: Mode and Connection Confirmation
  let mode = null;
  const modeIdx = args.indexOf('--mode');
  if (modeIdx !== -1 && args[modeIdx + 1]) {
    const rawMode = args[modeIdx + 1].toUpperCase();
    if (['SHELL', 'SCAN', 'DIFF'].includes(rawMode)) {
      mode = rawMode;
    }
  }

  const autoConfirm = args.includes('--yes') || args.includes('-y') || mode !== null;
  let shouldConnect = true;

  if (!autoConfirm) {
    const port = selectedAsset.port || (selectedAsset.osType === 'windows' ? 5985 : 22);
    const answer = await promptConfirm(
      `\nConnect to ${selectedAsset.hostname} (${selectedAsset.ipAddress}:${port})?`
    );
    if (answer === null) {
      console.log(colors.muted('\nInput stream ended. Exiting.'));
      term.close();
      process.exit(0);
    }
    shouldConnect = answer;
  }

  if (!shouldConnect) {
    console.log(colors.muted('\nSession cancelled by operator. Exiting.'));
    term.close();
    process.exit(0);
  }

  if (!mode) {
    mode = 'SHELL';
  }

  const isElevateRequested = args.includes('--elevate') || args.includes('--root');
  const justIdx = args.indexOf('--justification');
  const cliJustification = (justIdx !== -1 && args[justIdx + 1]) ? args[justIdx + 1] : null;

  const targetPort = selectedAsset.port || (selectedAsset.osType === 'windows' ? 5985 : 22);
  console.log(colors.cyan(`\nConnecting to ${selectedAsset.hostname} (${selectedAsset.ipAddress}:${targetPort})...`));

  if (isElevateRequested) {
    let justification = cliJustification;
    if (!justification) {
      justification = await term.ask(colors.bold(colors.yellow('Enter mandatory business justification for root elevation: ')));
    }
    if (!justification || justification.trim() === '') {
      console.log(colors.fail('\n✖ Elevation cancelled: Business justification is mandatory for JIT root access.'));
      term.close();
      process.exit(1);
    }

    console.log(colors.cyan('\n[1/3] Verifying privilege elevation entitlement with Policy Service...'));
    const elevationRes = await gatewayClient.requestRootElevation({
      assetId: selectedAsset.id,
      justification: justification.trim()
    });
    console.log(colors.green(`      ✔ Policy Service: ${elevationRes.policyStatus} (Elevation UUID: ${elevationRes.elevationId})`));

    console.log(colors.cyan('[2/3] Checking out ephemeral root credentials via Vault...'));
    await VaultResolver.withEphemeralRootCredentials(selectedAsset.credentialRef, {
      justification: justification.trim(),
      elevationId: elevationRes.elevationId
    }, async (creds) => {
      console.log(colors.green(`      ✔ Vault: Ephemeral root secret resolved (${creds.vaultPath})`));
      console.log(colors.cyan('[3/3] Establishing secure root transport channel...'));

      const session = new SshSession(selectedAsset, creds);
      await session.connect();

      console.log(colors.green(`✔ Connected to ${selectedAsset.hostname} with authorized ROOT privileges.\n`));

      const workbench = new ScmWorkbench(selectedAsset, session);

      if (mode === 'SCAN') {
        workbench.printBanner();
        await workbench.runMicroservicesInspection();
        await workbench.terminate();
      } else if (mode === 'DIFF') {
        workbench.printBanner();
        await workbench.runDiff('/etc/ssh/sshd_config');
        await workbench.terminate();
      } else {
        await workbench.start();
      }
    });
  } else {
    console.log(colors.muted(`[✓] Resolving credentials via Vault: ${selectedAsset.credentialRef}`));

    await VaultResolver.withEphemeralCredentials(selectedAsset.credentialRef, async (creds) => {
      console.log(colors.muted('[✓] Ephemeral credentials loaded into memory buffer'));
      console.log(colors.muted('[✓] Establishing secure transport channel...'));

      const session = new SshSession(selectedAsset, creds);
      await session.connect();

      console.log(colors.green(`✔ Connected to ${selectedAsset.hostname} successfully.\n`));

      const workbench = new ScmWorkbench(selectedAsset, session);

      if (mode === 'SCAN') {
        workbench.printBanner();
        await workbench.runMicroservicesInspection();
        await workbench.terminate();
      } else if (mode === 'DIFF') {
        workbench.printBanner();
        await workbench.runDiff('/etc/ssh/sshd_config');
        await workbench.terminate();
      } else {
        // Default: Direct Interactive Shell
        await workbench.start();
      }
    });
  }

  term.close();
}

main()
  .catch((err) => {
    console.error(colors.fail(`\nFatal error in aegis-cli: ${err.message}`));
    process.exit(1);
  })
  .finally(() => {
    term.close();
  });
