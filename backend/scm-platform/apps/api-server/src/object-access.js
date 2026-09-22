/**
 * Object-level (row) authorization helpers.
 * Route RBAC still applies; these scope list/get/mutate by ownership.
 */

const UNRESTRICTED_ROLES = new Set(['Security Admin', 'Platform Admin']);
const AUDITOR_ROLES = new Set(['Auditor']);
const APPROVER_ROLES = new Set(['Risk Approver']);

function rolesOf(actor) {
  return Array.isArray(actor?.roles) ? actor.roles : [];
}

function isUnrestricted(actor) {
  return rolesOf(actor).some((r) => UNRESTRICTED_ROLES.has(r));
}

function isAuditor(actor) {
  return rolesOf(actor).some((r) => AUDITOR_ROLES.has(r));
}

function isApprover(actor) {
  return rolesOf(actor).some((r) => APPROVER_ROLES.has(r));
}

function canReadAll(actor) {
  return isUnrestricted(actor) || isAuditor(actor);
}

function ownsAsset(actor, asset) {
  if (!actor?.id || !asset) return false;
  return asset.owner_user_id === actor.id || asset.fallback_owner_user_id === actor.id;
}

function sameTenant(actor, object) {
  if (!actor?.tenant_id || !object?.tenant_id) return true;
  return actor.tenant_id === object.tenant_id;
}

function ownsFinding(actor, finding) {
  if (!actor?.id || !finding) return false;
  return finding.owner_user_id === actor.id;
}

/**
 * Risk Approver may read findings assigned to them (owner_user_id), or exception-related.
 */
function approverMayAccessFinding(finding) {
  if (!finding) return false;
  if (finding.owner_user_id) return true; // checked against actor in assertFindingAccess
  if (finding.has_exception_request) return true;
  if (['exception_requested', 'exception_approved'].includes(finding.status)) return true;
  return false;
}

/**
 * @param {'read'|'write'} action
 */
function assertAssetAccess(actor, asset, action = 'read') {
  if (!asset) return;
  if (!sameTenant(actor, asset)) {
    const err = new Error('object access denied');
    err.code = 'FORBIDDEN';
    throw err;
  }
  if (canReadAll(actor) && action === 'read') return;
  if (isUnrestricted(actor)) return;
  if (ownsAsset(actor, asset)) return;
  const err = new Error('object access denied');
  err.code = 'FORBIDDEN';
  throw err;
}

function assertFindingAccess(actor, finding, action = 'read') {
  if (!finding) return;
  if (!sameTenant(actor, finding)) {
    const err = new Error('object access denied');
    err.code = 'FORBIDDEN';
    throw err;
  }
  if (canReadAll(actor) && action === 'read') return;
  if (isUnrestricted(actor)) return;
  if (ownsFinding(actor, finding)) return;
  if (isApprover(actor) && (action === 'read' || action === 'write')) {
    if (finding.owner_user_id === actor.id) return;
    if (finding.has_exception_request) return;
    if (['exception_requested', 'exception_approved'].includes(finding.status)) return;
  }
  const err = new Error('object access denied');
  err.code = 'FORBIDDEN';
  throw err;
}

/**
 * SQL fragment + values to scope asset lists for non-admin actors.
 */
function assetScopeFilter(actor, startIndex = 1) {
  if (!actor || canReadAll(actor) || isUnrestricted(actor)) {
    return { sql: '', values: [] };
  }
  return {
    sql: ` AND (owner_user_id = $${startIndex} OR fallback_owner_user_id = $${startIndex})`,
    values: [actor.id]
  };
}

function findingScopeFilter(actor, startIndex = 1) {
  if (!actor || canReadAll(actor) || isUnrestricted(actor)) {
    return { sql: '', values: [] };
  }
  if (isApprover(actor)) {
    // Assigned to approver (owner_user_id) OR any exception request exists
    return {
      sql: ` AND (
        f.owner_user_id = $${startIndex}
        OR EXISTS (
          SELECT 1 FROM exception_requests er
          WHERE er.finding_id = f.id
        )
        OR f.status IN ('exception_requested', 'exception_approved')
      )`,
      values: [actor.id]
    };
  }
  return {
    sql: ` AND f.owner_user_id = $${startIndex}`,
    values: [actor.id]
  };
}

module.exports = {
  assertAssetAccess,
  assertFindingAccess,
  assetScopeFilter,
  findingScopeFilter,
  ownsAsset,
  ownsFinding,
  canReadAll,
  isUnrestricted,
  isApprover,
  approverMayAccessFinding
};
