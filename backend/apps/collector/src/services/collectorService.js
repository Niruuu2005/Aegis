import crypto from 'node:crypto';
import { VaultResolver } from './vaultResolver.js';
import { SshAdapter } from '../adapters/sshAdapter.js';
import { WinrmAdapter } from '../adapters/winrmAdapter.js';
import { FixtureAdapter } from '../adapters/fixtureAdapter.js';
import { createLogger } from '@aegis/logger';

const logger = createLogger('collector:service');

export class CollectorService {
  constructor(brokerClient) {
    this.brokerClient = brokerClient;
    this.collectorId = `collector-${process.env.HOSTNAME || 'local-worker'}`;
    this.auditsExecuted = 0;
    this.evidenceCollected = 0;
    this.isListening = false;
  }

  /**
   * Executes a single control inspection against a target asset
   */
  async executeControlInspection({ jobId, control, target, correlationId }) {
    const targetPlatform = (target.osType || target.platform || 'linux').toLowerCase();
    const vaultUri = target.credentialRef || 'vault://linux/prod/read-only';

    const result = await VaultResolver.withEphemeralCredentials(vaultUri, correlationId, async (creds) => {
      let execResult;
      if (targetPlatform === 'linux') {
        execResult = await SshAdapter.execute(control, target, creds);
      } else if (targetPlatform === 'windows') {
        execResult = await WinrmAdapter.execute(control, target, creds);
      } else {
        execResult = await FixtureAdapter.execute(control, target);
      }
      return execResult;
    });

    const output = result.output || '';
    const sha256 = crypto.createHash('sha256').update(output).digest('hex');

    const controlCode = control.controlCode || control.control_code || control.controlId || 'CIS-CHECK-01';
    const targetId = target.id || target.assetId || 'target-01';

    // Structured Evidence Contract (docs/microservices.md Section 5)
    const evidence = {
      jobId,
      controlId: controlCode,
      targetId,
      collectedAt: new Date().toISOString(),
      status: result.status || (result.exitCode === 0 ? 'SUCCESS' : 'FAILED'),
      output,
      exitCode: result.exitCode ?? 0,
      sha256,
      collectorId: this.collectorId
    };

    this.evidenceCollected++;
    logger.info('Collected structured evidence', {
      jobId,
      controlCode,
      sha256: sha256.substring(0, 12),
      correlationId
    });

    return evidence;
  }

  /**
   * Handles dispatched scan job from message broker
   */
  async handleScanJob(jobMessage) {
    const { jobId, assetId, policyId, correlationId } = jobMessage;
    this.auditsExecuted++;

    logger.info(`Starting execution of scan job ${jobId} for asset ${assetId}`, { jobId, correlationId });

    // 1. Resolve target asset dynamically
    let target = jobMessage.target;
    if (!target) {
      target = {
        id: assetId,
        osType: jobMessage.osType || 'linux',
        ipAddress: jobMessage.ipAddress || '127.0.0.1',
        port: jobMessage.port || 22,
        credentialRef: jobMessage.credentialRef || 'vault://linux/prod/audit'
      };
      // Try resolving target metadata from asset-service if available
      try {
        const assetUrl = (process.env.ASSET_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
        const res = await fetch(`${assetUrl}/api/v1/assets/${assetId}`, {
          headers: { 'x-correlation-id': correlationId || '' },
          signal: AbortSignal.timeout(1500)
        });
        if (res.ok) {
          const body = await res.json();
          const assetData = body.data || body;
          target.ipAddress = assetData.ipAddress || assetData.ip_address || target.ipAddress;
          target.osType = assetData.osType || assetData.os_type || target.osType;
          target.credentialRef = assetData.credentialRef || assetData.credential_ref || target.credentialRef;
          target.hostname = assetData.hostname || target.hostname;
        }
      } catch (err) {
        logger.debug('Asset service lookup deferred, using job target parameters', { assetId, error: err.message });
      }
    }

    // 2. Resolve controls dynamically
    let controls = jobMessage.controls;
    if (!controls || !Array.isArray(controls) || controls.length === 0) {
      // Try resolving from policy-service if available
      try {
        const policyUrl = (process.env.POLICY_SERVICE_URL || 'http://localhost:3002').replace(/\/$/, '');
        const res = await fetch(`${policyUrl}/api/v1/policies/${policyId}`, {
          headers: { 'x-correlation-id': correlationId || '' },
          signal: AbortSignal.timeout(1500)
        });
        if (res.ok) {
          const body = await res.json();
          const policyData = body.data || body;
          if (Array.isArray(policyData.controls) && policyData.controls.length > 0) {
            controls = policyData.controls.map(c => ({
              id: c.id,
              controlCode: c.controlCode || c.control_code,
              commandAssertion: c.commandAssertion || c.command_assertion,
              expectedValue: c.expectedValue || c.expected_value,
              severity: c.severity || 'HIGH',
              title: c.title
            }));
          }
        }
      } catch (err) {
        logger.debug('Policy service lookup deferred, using standard baseline controls', { policyId, error: err.message });
      }
    }

    // Baseline fallback if controls still unpopulated
    if (!controls || controls.length === 0) {
      const isWin = (target.osType || '').toLowerCase().includes('win');
      controls = isWin
        ? [
            { controlCode: 'CIS-WIN-SMB-01', commandAssertion: 'Get-ItemProperty -Path "HKLM:\\System\\CurrentControlSet\\Services\\LanmanServer\\Parameters" -Name SMB1', severity: 'HIGH' },
            { controlCode: 'CIS-WIN-UAC-01', commandAssertion: 'Get-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name EnableLUA', severity: 'HIGH' },
            { controlCode: 'CIS-WIN-AUDIT-01', commandAssertion: 'auditpol /get /category:*', severity: 'MEDIUM' }
          ]
        : [
            { controlCode: 'CIS-LNX-SSH-01', commandAssertion: 'grep "^PermitRootLogin" /etc/ssh/sshd_config', severity: 'HIGH' },
            { controlCode: 'CIS-LNX-SSH-02', commandAssertion: 'grep "^Protocol" /etc/ssh/sshd_config', severity: 'HIGH' },
            { controlCode: 'CIS-LNX-PW-01', commandAssertion: 'grep "^PASS_MIN_LEN" /etc/login.defs', severity: 'MEDIUM' }
          ];
    }

    const collectedEvidences = [];
    for (const ctrl of controls) {
      const ev = await this.executeControlInspection({
        jobId,
        control: ctrl,
        target,
        correlationId
      });
      collectedEvidences.push(ev);

      // Publish standardized evidence envelope onto scm.scan.results
      if (this.brokerClient) {
        await this.brokerClient.publishResult({
          type: 'EVIDENCE_COLLECTED',
          assessmentId: jobMessage.assessmentId || jobId,
          jobId,
          assetId: target.id || assetId,
          policyVersionId: jobMessage.policyVersionId || policyId,
          control: ctrl,
          evidence: ev,
          correlationId,
          collectedAt: ev.collectedAt,
          collectorId: this.collectorId
        }, { correlationId });
      }
    }

    return collectedEvidences;
  }

  getMetrics() {
    return {
      collectorId: this.collectorId,
      auditsExecuted: this.auditsExecuted,
      evidenceCollected: this.evidenceCollected,
      isListening: this.isListening
    };
  }
}
