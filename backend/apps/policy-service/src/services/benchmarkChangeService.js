import { query } from '../db/index.js';
import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('policy-service:benchmarkChangeService');

/**
 * Benchmark Drift & Change Notification Engine (Item 3.18)
 *
 * Compares benchmark revisions, calculates control drift between SemVer releases,
 * and notifies SecOps teams of added, deprecated, and modified security baselines.
 */
export class BenchmarkChangeService {
  /**
   * Compares two versions of a policy and generates a structured change delta
   *
   * @param {string} policyId - Policy UUID
   * @param {string} baseVersion - Starting version (e.g. 'v1.0.0')
   * @param {string} targetVersion - Updated version (e.g. 'v1.1.0')
   * @param {object} [brokerClient] - Message broker client for publishing change alerts
   * @returns {Promise<object>} Structured comparison report
   */
  static async compareVersions(policyId, baseVersion, targetVersion, brokerClient) {
    const policyRes = await query('SELECT * FROM policies WHERE id = $1', [policyId]);
    if (policyRes.rows.length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Policy Not Found',
        status: 404,
        detail: `Policy with ID '${policyId}' was not found.`
      });
    }
    const policy = policyRes.rows[0];

    // Fetch controls for baseVersion
    const baseRes = await query(`
      SELECT c.* FROM controls c
      JOIN policy_versions pv ON c.policy_version_id = pv.id
      WHERE pv.policy_id = $1 AND pv.version = $2
    `, [policyId, baseVersion]);

    // Fetch controls for targetVersion
    const targetRes = await query(`
      SELECT c.* FROM controls c
      JOIN policy_versions pv ON c.policy_version_id = pv.id
      WHERE pv.policy_id = $1 AND pv.version = $2
    `, [policyId, targetVersion]);

    const baseControls = new Map(baseRes.rows.map(c => [c.control_code, c]));
    const targetControls = new Map(targetRes.rows.map(c => [c.control_code, c]));

    const addedControls = [];
    const removedControls = [];
    const modifiedControls = [];
    let unchangedCount = 0;

    // Detect Added & Modified
    for (const [code, targetCtrl] of targetControls.entries()) {
      if (!baseControls.has(code)) {
        addedControls.push({
          controlCode: code,
          title: targetCtrl.title,
          severity: targetCtrl.severity,
          commandAssertion: targetCtrl.command_assertion
        });
      } else {
        const baseCtrl = baseControls.get(code);
        const changes = [];

        if (baseCtrl.severity !== targetCtrl.severity) {
          changes.push({ field: 'severity', from: baseCtrl.severity, to: targetCtrl.severity });
        }
        if (baseCtrl.command_assertion !== targetCtrl.command_assertion) {
          changes.push({ field: 'commandAssertion', from: baseCtrl.command_assertion, to: targetCtrl.command_assertion });
        }
        if (JSON.stringify(baseCtrl.expected_value) !== JSON.stringify(targetCtrl.expected_value)) {
          changes.push({ field: 'expectedValue', from: baseCtrl.expected_value, to: targetCtrl.expected_value });
        }

        if (changes.length > 0) {
          modifiedControls.push({
            controlCode: code,
            title: targetCtrl.title,
            changes
          });
        } else {
          unchangedCount++;
        }
      }
    }

    // Detect Removed
    for (const [code, baseCtrl] of baseControls.entries()) {
      if (!targetControls.has(code)) {
        removedControls.push({
          controlCode: code,
          title: baseCtrl.title,
          severity: baseCtrl.severity
        });
      }
    }

    const report = {
      policyId,
      policyName: policy.name,
      policyCode: policy.code,
      baseVersion,
      targetVersion,
      comparedAt: new Date().toISOString(),
      summary: {
        totalBaseControls: baseControls.size,
        totalTargetControls: targetControls.size,
        addedCount: addedControls.length,
        removedCount: removedControls.length,
        modifiedCount: modifiedControls.length,
        unchangedCount
      },
      addedControls,
      removedControls,
      modifiedControls
    };

    logger.info('Benchmark version drift comparison computed', {
      policyCode: policy.code,
      baseVersion,
      targetVersion,
      added: addedControls.length,
      modified: modifiedControls.length,
      removed: removedControls.length
    });

    // Publish change alert if broker client available
    if (brokerClient && (addedControls.length > 0 || modifiedControls.length > 0 || removedControls.length > 0)) {
      try {
        await brokerClient.publishResult({
          type: 'BENCHMARK_DRIFT_ALERT',
          policyId,
          policyCode: policy.code,
          baseVersion,
          targetVersion,
          summary: report.summary
        }, { correlationId: `drift-${Date.now()}` });
      } catch (err) {
        logger.warn('Failed to publish benchmark drift alert to broker', { error: err.message });
      }
    }

    return report;
  }
}
