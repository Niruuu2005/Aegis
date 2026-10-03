import { query } from '../db/index.js';
import { 
  ProblemDetailsException, 
  isValidUuid, 
  PlatformType, 
  PolicyStatus, 
  ControlSeverity, 
  AssertionOperator 
} from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('policy-service:policyService');

export class PolicyService {
  static async listPolicies({ platform, status, page = 1, limit = 20 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const offset = (pageNum - 1) * limitNum;

    const conditions = [];
    const params = [];

    if (platform) {
      params.push(platform.toLowerCase());
      conditions.push(`p.target_platform = $${params.length}`);
    }

    if (status) {
      params.push(status.toLowerCase());
      conditions.push(`pv.status = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countSql = `
      SELECT COUNT(DISTINCT p.id) as total
      FROM policies p
      LEFT JOIN policy_versions pv ON p.id = pv.policy_id
      ${whereClause}
    `;
    const countRes = await query(countSql, params);
    const total = parseInt(countRes.rows[0]?.total || '0', 10);

    const listSql = `
      SELECT 
        p.id,
        p.name,
        p.code,
        p.description,
        p.target_platform,
        p.created_at,
        p.updated_at,
        json_agg(
          json_build_object(
            'id', pv.id,
            'version', pv.version,
            'status', pv.status,
            'published_at', pv.published_at
          ) ORDER BY pv.created_at DESC
        ) FILTER (WHERE pv.id IS NOT NULL) as versions
      FROM policies p
      LEFT JOIN policy_versions pv ON p.id = pv.policy_id
      ${whereClause}
      GROUP BY p.id
      ORDER BY p.name ASC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `;

    params.push(limitNum, offset);
    const res = await query(listSql, params);

    return {
      policies: res.rows.map(row => ({
        ...row,
        versions: row.versions || []
      })),
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum)
      }
    };
  }

  static async createPolicy(data, correlationId) {
    const { name, code, description, targetPlatform, initialVersion = 'v1.0.0' } = data;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'Policy name is required and cannot be empty.',
        correlationId
      });
    }

    if (!code || typeof code !== 'string' || code.trim().length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'Policy code is required and must be unique.',
        correlationId
      });
    }

    const validPlatforms = Object.values(PlatformType);
    if (!targetPlatform || !validPlatforms.includes(targetPlatform.toLowerCase())) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: `targetPlatform must be one of: ${validPlatforms.join(', ')}`,
        correlationId
      });
    }

    // Check code uniqueness
    const existing = await query('SELECT id FROM policies WHERE code = $1', [code.trim()]);
    if (existing.rows.length > 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/conflict',
        title: 'Policy Code Conflict',
        status: 409,
        detail: `Policy with code '${code}' already exists.`,
        correlationId
      });
    }

    // Insert policy
    const policyRes = await query(`
      INSERT INTO policies (name, code, description, target_platform)
      VALUES ($1, $2, $3, $4)
      RETURNING id, name, code, description, target_platform, created_at, updated_at
    `, [name.trim(), code.trim(), description || null, targetPlatform.toLowerCase()]);

    const policy = policyRes.rows[0];

    // Create initial draft version
    const versionRes = await query(`
      INSERT INTO policy_versions (policy_id, version, status, description)
      VALUES ($1, $2, 'draft', 'Initial draft version')
      RETURNING id, version, status, created_at
    `, [policy.id, initialVersion]);

    policy.versions = [versionRes.rows[0]];

    logger.info('Created new policy', { policyId: policy.id, code: policy.code, correlationId });
    return policy;
  }

  static async getPolicyById(id, correlationId) {
    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Invalid Identifier',
        status: 400,
        detail: `Policy ID '${id}' is not a valid UUID.`,
        correlationId
      });
    }

    const res = await query(`
      SELECT 
        p.id,
        p.name,
        p.code,
        p.description,
        p.target_platform,
        p.created_at,
        p.updated_at,
        json_agg(
          json_build_object(
            'id', pv.id,
            'version', pv.version,
            'status', pv.status,
            'description', pv.description,
            'created_at', pv.created_at,
            'published_at', pv.published_at
          ) ORDER BY pv.created_at DESC
        ) FILTER (WHERE pv.id IS NOT NULL) as versions
      FROM policies p
      LEFT JOIN policy_versions pv ON p.id = pv.policy_id
      WHERE p.id = $1
      GROUP BY p.id
    `, [id]);

    if (res.rows.length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Policy Not Found',
        status: 404,
        detail: `Policy with id '${id}' was not found.`,
        correlationId
      });
    }

    const row = res.rows[0];
    return {
      ...row,
      versions: row.versions || []
    };
  }

  static async getPolicyControls(policyId, { version, correlationId } = {}) {
    if (!isValidUuid(policyId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Invalid Identifier',
        status: 400,
        detail: `Policy ID '${policyId}' is not a valid UUID.`,
        correlationId
      });
    }

    // Resolve target version
    let versionQuery = `
      SELECT id, version, status 
      FROM policy_versions 
      WHERE policy_id = $1 
    `;
    const versionParams = [policyId];

    if (version) {
      versionParams.push(version);
      versionQuery += ` AND version = $2`;
    } else {
      versionQuery += ` ORDER BY CASE WHEN status = 'published' THEN 1 ELSE 2 END, created_at DESC LIMIT 1`;
    }

    const versionRes = await query(versionQuery, versionParams);
    if (versionRes.rows.length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Policy Version Not Found',
        status: 404,
        detail: `No matching version found for policy '${policyId}'.`,
        correlationId
      });
    }

    const activeVersion = versionRes.rows[0];

    // Query controls with framework mappings
    const controlsRes = await query(`
      SELECT 
        c.id,
        c.control_code,
        c.title,
        c.description,
        c.severity,
        c.platform,
        c.command_assertion,
        c.operator,
        c.expected_value,
        c.remediation_script,
        c.remediation_type,
        c.rego_rule,
        c.scap_rule_id,
        c.created_at,
        json_agg(
          json_build_object(
            'framework', fm.framework_name,
            'version', fm.framework_version,
            'frameworkControlId', fm.framework_control_id,
            'mappingStrength', fm.mapping_strength
          )
        ) FILTER (WHERE fm.id IS NOT NULL) as framework_mappings
      FROM controls c
      LEFT JOIN framework_mappings fm ON c.id = fm.control_id
      WHERE c.policy_version_id = $1
      GROUP BY c.id
      ORDER BY c.control_code ASC
    `, [activeVersion.id]);

    return {
      policyId,
      version: activeVersion.version,
      status: activeVersion.status,
      controlsCount: controlsRes.rows.length,
      controls: controlsRes.rows.map(ctrl => ({
        ...ctrl,
        framework_mappings: ctrl.framework_mappings || []
      }))
    };
  }

  static async createPolicyVersion(policyId, { version, description }, correlationId) {
    if (!isValidUuid(policyId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Invalid Identifier',
        status: 400,
        detail: `Policy ID '${policyId}' is not a valid UUID.`,
        correlationId
      });
    }

    if (!version || !/^v?[0-9]+\.[0-9]+\.[0-9]+$/i.test(version)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Invalid Version Format',
        status: 400,
        detail: "Version must follow semantic versioning format (e.g., 'v1.1.0' or '1.1.0').",
        correlationId
      });
    }

    const formattedVersion = version.startsWith('v') ? version : `v${version}`;

    // Verify policy exists
    const policyRes = await query('SELECT id FROM policies WHERE id = $1', [policyId]);
    if (policyRes.rows.length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Policy Not Found',
        status: 404,
        detail: `Policy with id '${policyId}' was not found.`,
        correlationId
      });
    }

    // Check version uniqueness for this policy
    const existingVersion = await query(
      'SELECT id FROM policy_versions WHERE policy_id = $1 AND version = $2',
      [policyId, formattedVersion]
    );

    if (existingVersion.rows.length > 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/conflict',
        title: 'Version Conflict',
        status: 409,
        detail: `Version '${formattedVersion}' already exists for policy '${policyId}'.`,
        correlationId
      });
    }

    const res = await query(`
      INSERT INTO policy_versions (policy_id, version, status, description)
      VALUES ($1, $2, 'draft', $3)
      RETURNING id, policy_id, version, status, description, created_at
    `, [policyId, formattedVersion, description || null]);

    logger.info('Created new policy version draft', { policyId, version: formattedVersion, correlationId });
    return res.rows[0];
  }

  static async publishPolicyVersion(policyId, versionId, correlationId) {
    if (!isValidUuid(policyId) || !isValidUuid(versionId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Invalid Identifier',
        status: 400,
        detail: 'Both policyId and versionId must be valid UUIDs.',
        correlationId
      });
    }

    const versionRes = await query(
      'SELECT id, status, version FROM policy_versions WHERE id = $1 AND policy_id = $2',
      [versionId, policyId]
    );

    if (versionRes.rows.length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Policy Version Not Found',
        status: 404,
        detail: `Version '${versionId}' for policy '${policyId}' was not found.`,
        correlationId
      });
    }

    const current = versionRes.rows[0];
    if (current.status === 'published') {
      return {
        id: current.id,
        version: current.version,
        status: 'published',
        message: 'Version is already published.'
      };
    }

    const updated = await query(`
      UPDATE policy_versions
      SET status = 'published', published_at = NOW()
      WHERE id = $1
      RETURNING id, policy_id, version, status, published_at
    `, [versionId]);

    logger.info('Published policy version (now immutable)', { policyId, versionId, version: current.version, correlationId });
    return updated.rows[0];
  }

  static async addControlToVersion(versionId, controlData, correlationId) {
    if (!isValidUuid(versionId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Invalid Identifier',
        status: 400,
        detail: 'versionId must be a valid UUID.',
        correlationId
      });
    }

    const {
      controlCode,
      title,
      description,
      severity = 'medium',
      platform = 'linux',
      commandAssertion,
      operator = 'equals',
      expectedValue = {},
      remediationScript,
      regoRule
    } = controlData;

    const res = await query(`
      INSERT INTO controls (
        policy_version_id, control_code, title, description, severity,
        platform, command_assertion, operator, expected_value,
        remediation_script, rego_rule
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *;
    `, [
      versionId,
      controlCode,
      title || controlCode,
      description || null,
      severity.toLowerCase(),
      platform.toLowerCase(),
      commandAssertion || 'echo compliant',
      operator,
      JSON.stringify(expectedValue),
      remediationScript || null,
      regoRule || null
    ]);

    return res.rows[0];
  }
}

