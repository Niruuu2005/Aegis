import { query } from '../db/index.js';
import { 
  AssetStatus, 
  AssetCriticality, 
  TargetType, 
  AssetType,
  LifecycleState,
  isValidVaultUri, 
  isValidUuid, 
  ProblemDetailsException 
} from '@aegis/contracts';
import { createLogger } from '@aegis/logger';
import { CloudDiscoveryProvider } from '../discovery/cloudDiscoveryProvider.js';
import { K8sDiscoveryProvider } from '../discovery/k8sDiscoveryProvider.js';
import { ApplianceInventoryService } from '../discovery/applianceInventoryService.js';
import { LifecycleReconciler } from '../discovery/lifecycleReconciler.js';
import { CmdbSyncService } from '../discovery/cmdbSyncService.js';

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
    tags = [],
    assetType,
    lifecycleState = LifecycleState.ACTIVE,
    platformMetadata = {},
    adDomain,
    adOu,
    osVersion,
    osEdition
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

    // Determine assetType if not explicitly supplied
    let cleanAssetType = assetType ? assetType.toLowerCase() : null;
    if (!cleanAssetType) {
      if (cleanOsType === 'windows') cleanAssetType = AssetType.WINDOWS_SERVER;
      else if (cleanOsType === 'kubernetes') cleanAssetType = AssetType.KUBERNETES_NODE;
      else if (cleanOsType === 'network') cleanAssetType = AssetType.NETWORK_APPLIANCE;
      else cleanAssetType = AssetType.SERVER;
    }

    // Windows Server AD Metadata Enrichment (1.10)
    const meta = platformMetadata && typeof platformMetadata === 'object' ? { ...platformMetadata } : {};
    if (cleanOsType === 'windows') {
      if (adDomain) meta.adDomain = adDomain.trim();
      if (adOu) meta.adOu = adOu.trim();
      if (osVersion) meta.osVersion = osVersion.trim();
      if (osEdition) meta.osEdition = osEdition.trim();
      if (!meta.osEdition && cleanAssetType === AssetType.WINDOWS_SERVER) {
        meta.osEdition = 'Windows Server 2022 Datacenter';
      }
    }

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
        hostname, ip_address, os_type, environment, criticality, network_zone, credential_ref, status, tags,
        asset_type, lifecycle_state, platform_metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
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
      Array.isArray(tags) ? tags : [],
      cleanAssetType,
      lifecycleState || LifecycleState.ACTIVE,
      JSON.stringify(meta)
    ]);

    logger.info('Created new asset', {
      assetId: rows[0].id,
      hostname: cleanHostname,
      assetType: cleanAssetType,
      correlationId
    });
    return rows[0];
  }

  /**
   * Retrieve asset list with filtering, substring search, and pagination
   */
  static async listAssets({ environment, osType, networkZone, status, assetType, lifecycleState, q, limit = 50, offset = 0 } = {}) {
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
    if (assetType) {
      conditions.push(`asset_type = $${idx++}`);
      params.push(assetType.toLowerCase());
    }
    if (lifecycleState) {
      conditions.push(`lifecycle_state = $${idx++}`);
      params.push(lifecycleState.toUpperCase());
    }
    if (q) {
      conditions.push(`(hostname ILIKE $${idx} OR ip_address ILIKE $${idx} OR platform_metadata::text ILIKE $${idx})`);
      params.push(`%${q}%`);
      idx++;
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
    if (updates.lifecycleState) {
      fields.push(`lifecycle_state = $${idx++}`);
      params.push(updates.lifecycleState.toUpperCase());
    }
    if (updates.tags && Array.isArray(updates.tags)) {
      fields.push(`tags = $${idx++}`);
      params.push(updates.tags);
    }
    if (updates.platformMetadata && typeof updates.platformMetadata === 'object') {
      const mergedMeta = { ...(existing.platform_metadata || {}), ...updates.platformMetadata };
      fields.push(`platform_metadata = $${idx++}`);
      params.push(JSON.stringify(mergedMeta));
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
      SET status = $1, lifecycle_state = $2, updated_at = NOW()
      WHERE id = $3
      RETURNING id, hostname, status, lifecycle_state;
    `;
    const { rows } = await query(sql, [AssetStatus.DECOMMISSIONED, LifecycleState.DECOMMISSIONED, id]);
    logger.info('Decommissioned asset', { assetId: id, correlationId });
    return rows[0];
  }

  /**
   * Cloud Infrastructure Discovery (CSPM Integration - 1.11)
   */
  static async discoverCloud({ provider = 'aws', region = 'us-east-1', persist = true } = {}, correlationId) {
    const discovered = await CloudDiscoveryProvider.discover({ provider, region });
    const registered = [];

    if (persist) {
      for (const item of discovered) {
        try {
          const asset = await this.createAsset(item, correlationId);
          registered.push(asset);
        } catch (err) {
          if (err.status === 409) {
            // Already registered; update last seen
            await query('UPDATE assets SET last_seen_at = NOW(), updated_at = NOW() WHERE hostname = $1', [item.hostname]);
            registered.push({ ...item, status: 'EXISTING_UPDATED' });
          } else {
            logger.warn('Failed to register discovered cloud asset', { hostname: item.hostname, error: err.message });
          }
        }
      }
    }

    return {
      provider,
      region,
      discoveredCount: discovered.length,
      registeredCount: registered.length,
      assets: persist ? registered : discovered
    };
  }

  /**
   * Kubernetes Node & Cluster Discovery (1.12)
   */
  static async discoverK8s({ clusterName = 'aegis-k8s-prod', namespace = 'default', persist = true } = {}, correlationId) {
    const discovered = await K8sDiscoveryProvider.discover({ clusterName, namespace });
    const registered = [];

    if (persist) {
      for (const item of discovered) {
        try {
          const asset = await this.createAsset(item, correlationId);
          registered.push(asset);
        } catch (err) {
          if (err.status === 409) {
            await query('UPDATE assets SET last_seen_at = NOW(), updated_at = NOW() WHERE hostname = $1', [item.hostname]);
            registered.push({ ...item, status: 'EXISTING_UPDATED' });
          } else {
            logger.warn('Failed to register discovered K8s node', { hostname: item.hostname, error: err.message });
          }
        }
      }
    }

    return {
      clusterName,
      discoveredCount: discovered.length,
      registeredCount: registered.length,
      nodes: persist ? registered : discovered
    };
  }

  /**
   * Network & Security Appliance Registration (1.13)
   */
  static async registerAppliance(payload, correlationId) {
    const validData = ApplianceInventoryService.validateAppliancePayload(payload, correlationId);
    return await this.createAsset(validData, correlationId);
  }

  /**
   * Ephemeral Target Lifecycle Reconciliation (1.14)
   */
  static async reconcileLifecycle({ maxAgeHours = 24, dryRun = false } = {}, correlationId) {
    return await LifecycleReconciler.reconcile({ maxAgeHours, dryRun, correlationId });
  }

  /**
   * CMDB Bi-Directional Synchronization (1.15)
   */
  static async syncCmdb({ system = 'servicenow', direction = 'import' } = {}, correlationId) {
    return await CmdbSyncService.sync({ system, direction, correlationId });
  }

  /**
   * CMDB Sync History
   */
  static async getCmdbSyncHistory(limit = 10) {
    return await CmdbSyncService.getSyncHistory(limit);
  }
}
