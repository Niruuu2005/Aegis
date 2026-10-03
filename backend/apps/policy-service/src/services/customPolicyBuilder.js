import { query } from '../db/index.js';
import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('policy-service:customPolicyBuilder');

/**
 * Custom Policy Builder Service (Item 3.16)
 *
 * Enables enterprise security teams to construct, validate, and publish
 * custom baseline policies with parameterized thresholds and custom assertions.
 */
export class CustomPolicyBuilder {
  /**
   * Constructs and publishes a new custom policy with bespoke controls
   *
   * @param {object} payload - Policy specification
   * @param {string} [correlationId] - Tracing correlation ID
   * @returns {Promise<object>} Created policy details
   */
  static async createCustomPolicy(payload, correlationId) {
    const { name, code, description, targetPlatform, controls = [] } = payload;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'Policy name is required and cannot be empty.',
        correlationId
      });
    }

    if (!targetPlatform || !['linux', 'windows', 'cloud', 'kubernetes', 'network', 'database'].includes(targetPlatform.toLowerCase())) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'targetPlatform must be one of: linux, windows, cloud, kubernetes, network, database.',
        correlationId
      });
    }

    // Ensure custom policy code has CUSTOM- prefix
    const rawCode = (code || name.replace(/[^a-zA-Z0-9]/g, '-')).toUpperCase();
    const policyCode = rawCode.startsWith('CUSTOM-') ? rawCode : `CUSTOM-${rawCode}`;

    if (!Array.isArray(controls) || controls.length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'Custom policy requires at least one control definition.',
        correlationId
      });
    }

    logger.info('Building custom security policy', { policyCode, targetPlatform, controlCount: controls.length, correlationId });

    // 1. Insert Policy
    const polRes = await query(`
      INSERT INTO policies (name, code, description, target_platform)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (code) DO UPDATE SET name = $1, description = $3, updated_at = NOW()
      RETURNING id;
    `, [name.trim(), policyCode, description || 'Tailored enterprise custom policy baseline.', targetPlatform.toLowerCase()]);

    const policyId = polRes.rows[0].id;

    // 2. Insert Initial Published Version
    const verRes = await query(`
      INSERT INTO policy_versions (policy_id, version, status, description, published_at)
      VALUES ($1, 'v1.0.0', 'published', 'Initial release of custom policy baseline.', NOW())
      ON CONFLICT (policy_id, version) DO UPDATE SET status = 'published'
      RETURNING id;
    `, [policyId]);

    const versionId = verRes.rows[0].id;

    // 3. Insert Custom Controls
    const createdControls = [];
    for (const ctrl of controls) {
      const rawCtrlCode = (ctrl.controlCode || `CTRL-${createdControls.length + 1}`).toUpperCase();
      const ctrlCode = rawCtrlCode.startsWith('CUSTOM-') ? rawCtrlCode : `CUSTOM-${rawCtrlCode}`;

      const severity = ['critical', 'high', 'medium', 'low'].includes((ctrl.severity || '').toLowerCase())
        ? ctrl.severity.toLowerCase()
        : 'medium';

      const operator = ['equals', 'not_equals', 'contains', 'regex_match', 'numeric_gte', 'numeric_lte', 'in_list'].includes(ctrl.operator)
        ? ctrl.operator
        : 'contains';

      const expectedValue = typeof ctrl.expectedValue === 'object' && ctrl.expectedValue !== null
        ? ctrl.expectedValue
        : { value: ctrl.expectedValue || 'compliant' };

      const ctrlRes = await query(`
        INSERT INTO controls (
          policy_version_id, control_code, title, description, severity,
          platform, command_assertion, operator, expected_value,
          remediation_script, rego_rule, is_custom
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true)
        ON CONFLICT (policy_version_id, control_code) DO UPDATE
        SET title = $3, command_assertion = $7, operator = $8, expected_value = $9, updated_at = NOW()
        RETURNING id;
      `, [
        versionId,
        ctrlCode,
        ctrl.title || ctrlCode,
        ctrl.description || 'Custom security configuration control assertion.',
        severity,
        targetPlatform.toLowerCase(),
        ctrl.commandAssertion || 'echo compliant',
        operator,
        JSON.stringify(expectedValue),
        ctrl.remediationScript || null,
        ctrl.regoRule || null
      ]);

      const controlId = ctrlRes.rows[0].id;

      // Framework Mappings (if specified)
      if (Array.isArray(ctrl.frameworkMappings)) {
        for (const fm of ctrl.frameworkMappings) {
          if (fm.frameworkName && fm.frameworkControlId) {
            await query(`
              INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
              VALUES ($1, $2, $3, $4, $5)
              ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;
            `, [
              controlId,
              fm.frameworkName,
              fm.frameworkVersion || 'v1.0',
              fm.frameworkControlId,
              fm.mappingStrength || 'direct'
            ]);
          }
        }
      }

      createdControls.push({
        id: controlId,
        controlCode: ctrlCode,
        title: ctrl.title || ctrlCode,
        severity,
        operator
      });
    }

    logger.info('Custom security policy created and published', { policyId, policyCode, controlsCreated: createdControls.length });

    return {
      policyId,
      versionId,
      code: policyCode,
      name: name.trim(),
      targetPlatform: targetPlatform.toLowerCase(),
      version: 'v1.0.0',
      status: 'published',
      controls: createdControls
    };
  }
}
