import { query } from '../db/index.js';
import { AssetStatus, LifecycleState } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('asset-service:lifecycleReconciler');

/**
 * Ephemeral Target Auto-Pruning & Lifecycle Reconciler
 * Automatically reconciles transient VMs, auto-scaling instances, and spot nodes.
 */
export class LifecycleReconciler {
  /**
   * Reconciles inactive ephemeral assets exceeding a retention TTL.
   *
   * @param {Object} options
   * @param {number} options.maxAgeHours - Maximum allowed hours since last_seen_at
   * @param {boolean} options.dryRun - If true, returns list without mutating database
   * @param {string} options.correlationId
   * @returns {Promise<Object>} Reconciliation summary
   */
  static async reconcile({ maxAgeHours = 24, dryRun = false, correlationId } = {}) {
    logger.info('Executing Ephemeral Target Lifecycle Reconciliation', {
      maxAgeHours,
      dryRun,
      correlationId
    });

    const cutoffSql = `NOW() - INTERVAL '${parseInt(maxAgeHours, 10)} hours'`;

    // Find candidates for auto-pruning
    const findSql = `
      SELECT id, hostname, ip_address, asset_type, lifecycle_state, status, last_seen_at
      FROM assets
      WHERE (lifecycle_state = $1 OR tags @> ARRAY['ephemeral'])
        AND status = $2
        AND last_seen_at < ${cutoffSql};
    `;

    const { rows: candidates } = await query(findSql, [
      LifecycleState.EPHEMERAL,
      AssetStatus.ACTIVE
    ]);

    logger.info(`Identified ${candidates.length} candidate ephemeral targets for lifecycle pruning`, {
      count: candidates.length,
      dryRun
    });

    if (dryRun || candidates.length === 0) {
      return {
        dryRun: Boolean(dryRun),
        maxAgeHours,
        reconciledCount: candidates.length,
        candidates
      };
    }

    // Execute auto-pruning: update lifecycle_state to STALE and status to DECOMMISSIONED
    const pruneIds = candidates.map(c => c.id);
    const updateSql = `
      UPDATE assets
      SET status = $1,
          lifecycle_state = $2,
          updated_at = NOW()
      WHERE id = ANY($3::uuid[])
      RETURNING id, hostname, status, lifecycle_state;
    `;

    const { rows: pruned } = await query(updateSql, [
      AssetStatus.DECOMMISSIONED,
      LifecycleState.DECOMMISSIONED,
      pruneIds
    ]);

    logger.info(`Successfully pruned ${pruned.length} ephemeral targets`, {
      prunedCount: pruned.length,
      correlationId
    });

    return {
      dryRun: false,
      maxAgeHours,
      reconciledCount: pruned.length,
      pruned
    };
  }
}
