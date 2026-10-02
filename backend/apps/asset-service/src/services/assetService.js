import { query } from '../db/index.js';
import { 
  AssetStatus, 
  AssetCriticality, 
  TargetType, 
  isValidVaultUri, 
  isValidUuid, 
  ProblemDetailsException 
} from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('asset-service:service');

export class AssetService {
  /**
   * Validate and create a new infrastructure asset
   */
  static async createAsset({
    hostname,
    ipAddress,
    osType,
    environment = 'prod',
    criticality = AssetCriticality.TIER_1,
    networkZone = 'default',
    credentialRef,
    tags = []
  }, correlationId) {
    if (!hostname || typeof hostname !== 'string' || hostname.trim().length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Validation Error',
        status: 400,
        detail: 'Hostname is required and cannot be empty.',
        correlationId
      });
    }

    if (!ipAddress || typeof ipAddress !== 'string') {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Validation Error',
        status: 400,
        detail: 'A valid IP address or FQDN is required.',
        correlationId
      });
    }

    if (!osType || !Object.values(TargetType).includes(osType.toLowerCase())) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Validation Error',
        status: 400,
        detail: `osType must be one of: ${Object.values(TargetType).join(', ')}.`,
        correlationId
      });
    }

    if (!isValidVaultUri(credentialRef)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/security-violation',
        title: 'Invalid Credential Reference',
        status: 400,
        detail: 'credentialRef must be a valid Vault URI adhering to vault://<path>. Plaintext secrets are strictly prohibited.',
        correlationId
      });
    }

    const cleanHostname = hostname.trim().toLowerCase();
    const cleanOsType = osType.toLowerCase();
    const cleanCriticality = criticality.toLowerCase();
    const cleanEnv = environment.toLowerCase();

    // Check for existing hostname
    const existing = await query('SELECT id FROM assets WHERE hostname = $1', [cleanHostname]);
    if (existing.rows.length > 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/conflict',
        title: 'Resource Conflict',
        status: 409,
        detail: `An asset with hostname "${cleanHostname}" already exists.`,
        correlationId
      });
    }

    const insertSql = `
      INSERT INTO assets (
        hostname, ip_address, os_type, environment, criticality, network_zone, credential_ref, status, tags
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *;
    `;

    const { rows } = await query(insertSql, [
      cleanHostname,
      ipAddress.trim(),
      cleanOsType,
      cleanEnv,
      cleanCriticality,
      networkZone.trim(),
      credentialRef.trim(),
      AssetStatus.ACTIVE,
      Array.isArray(tags) ? tags : []
    ]);

    logger.info('Created new asset', { assetId: rows[0].id, hostname: cleanHostname, correlationId });
    return rows[0];
  }

  /**
   * Retrieve asset list with filtering and pagination
   */
  static async listAssets({ environment, osType, networkZone, status, limit = 50, offset = 0 } = {}) {
    const conditions = [];
    const params = [];
    let idx = 1;

    if (environment) {
      conditions.push(`environment = $${idx++}`);
      params.push(environment.toLowerCase());
    }
    if (osType) {
      conditions.push(`os_type = $${idx++}`);
      params.push(osType.toLowerCase());
    }
    if (networkZone) {
      conditions.push(`network_zone = $${idx++}`);
      params.push(networkZone);
    }
    if (status) {
      conditions.push(`status = $${idx++}`);
      params.push(status.toUpperCase());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
    const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);

    const countSql = `SELECT COUNT(*) as total FROM assets ${whereClause};`;
    const totalRes = await query(countSql, params);
    const total = parseInt(totalRes.rows[0]?.total || '0', 10);

    params.push(safeLimit, safeOffset);
    const sql = `
      SELECT * FROM assets
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${idx++} OFFSET $${idx++};
    `;

    const { rows } = await query(sql, params);
    return {
      assets: rows,
      pagination: {
        total,
        limit: safeLimit,
        offset: safeOffset
      }
    };
  }

  /**
   * Retrieve asset by ID
   */
  static async getAssetById(id, correlationId) {
    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Identifier',
        status: 400,
        detail: 'Asset ID must be a valid UUID.',
        correlationId
      });
    }

    const { rows } = await query('SELECT * FROM assets WHERE id = $1', [id]);
    if (rows.length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Asset Not Found',
        status: 404,
        detail: `No asset found with ID "${id}".`,
        correlationId
      });
    }

    return rows[0];
  }

  /**
   * Update asset metadata
   */
  static async updateAsset(id, updates, correlationId) {
    const existing = await this.getAssetById(id, correlationId);

    const fields = [];
    const params = [id];
    let idx = 2;

    if (updates.ipAddress) {
      fields.push(`ip_address = $${idx++}`);
      params.push(updates.ipAddress.trim());
    }
    if (updates.criticality) {
      fields.push(`criticality = $${idx++}`);
      params.push(updates.criticality.toLowerCase());
    }
    if (updates.networkZone) {
      fields.push(`network_zone = $${idx++}`);
      params.push(updates.networkZone.trim());
    }
    if (updates.status && Object.values(AssetStatus).includes(updates.status.toUpperCase())) {
      fields.push(`status = $${idx++}`);
      params.push(updates.status.toUpperCase());
    }
    if (updates.tags && Array.isArray(updates.tags)) {
      fields.push(`tags = $${idx++}`);
      params.push(updates.tags);
    }
    if (updates.credentialRef) {
      if (!isValidVaultUri(updates.credentialRef)) {
        throw new ProblemDetailsException({
          type: 'https://aegis.local/errors/security-violation',
          title: 'Invalid Credential Reference',
          status: 400,
          detail: 'credentialRef must be a valid Vault URI adhering to vault://<path>.',
          correlationId
        });
      }
      fields.push(`credential_ref = $${idx++}`);
      params.push(updates.credentialRef.trim());
    }

    if (fields.length === 0) return existing;

    fields.push(`updated_at = NOW()`);
    const sql = `
      UPDATE assets
      SET ${fields.join(', ')}
      WHERE id = $1
      RETURNING *;
    `;

    const { rows } = await query(sql, params);
    logger.info('Updated asset', { assetId: id, correlationId });
    return rows[0];
  }

  /**
   * Soft-delete asset (sets status to DECOMMISSIONED)
   */
  static async deleteAsset(id, correlationId) {
    await this.getAssetById(id, correlationId);
    const sql = `
      UPDATE assets
      SET status = $1, updated_at = NOW()
      WHERE id = $2
      RETURNING id, hostname, status;
    `;
    const { rows } = await query(sql, [AssetStatus.DECOMMISSIONED, id]);
    logger.info('Decommissioned asset', { assetId: id, correlationId });
    return rows[0];
  }
}
