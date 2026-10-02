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

    // In a live environment, control list and target asset details are received in the job
    // or queried. For autonomous execution:
    const target = {
      id: assetId,
      osType: 'linux',
      ipAddress: '127.0.0.1',
      credentialRef: 'vault://linux/prod/audit'
    };

    const controls = [
      { controlCode: 'CIS-LNX-SSH-01', commandAssertion: 'grep "^PermitRootLogin" /etc/ssh/sshd_config' },
      { controlCode: 'CIS-LNX-SSH-02', commandAssertion: 'grep "^Protocol" /etc/ssh/sshd_config' },
      { controlCode: 'CIS-LNX-PW-01', commandAssertion: 'grep "^PASS_MIN_LEN" /etc/login.defs' }
    ];

    const collectedEvidences = [];
    for (const ctrl of controls) {
      const ev = await this.executeControlInspection({
        jobId,
        control: ctrl,
        target,
        correlationId
      });
      collectedEvidences.push(ev);

      // Publish individual evidence result onto scm.scan.results
      if (this.brokerClient) {
        await this.brokerClient.publishResult({
          type: 'EVIDENCE_COLLECTED',
          jobId,
          evidence: ev,
          correlationId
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
