/**
 * Aegis SCM — Hierarchical RBAC Engine
 * Role hierarchy: Platform Admin > Security Admin > Risk Approver > Auditor > Asset Owner > Viewer
 * Each higher role inherits ALL permissions of lower roles.
 */

const ROLE_HIERARCHY = [
  'Viewer',
  'Auditor',
  'Asset Owner',
  'Risk Approver',
  'Security Admin',
  'Platform Admin'
];

// Canonical permission set per role (cumulative — higher inherits lower)
const ROLE_PERMISSIONS = {
  Viewer:          ['asset.read', 'finding.read', 'scan.read', 'report.read', 'audit.read'],
  'Asset Owner':   ['asset.write', 'finding.update', 'finding.assign', 'exception.request'],
  Auditor:         ['policy.read', 'exception.read', 'report.generate'],
  'Risk Approver': ['exception.approve', 'scan.run'],
  'Security Admin':['asset.decommission', 'policy.create', 'policy.update', 'policy.publish', 'scan.cancel'],
  'Platform Admin':['admin.manage_integrations', 'admin.manage_users']
};

/**
 * Expand a role into its full cumulative permission set (role + all lower roles).
 * @param {string} role
 * @returns {Set<string>}
 */
function expandRolePermissions(role) {
  const idx = ROLE_HIERARCHY.indexOf(role);
  if (idx === -1) return new Set();
  const perms = new Set();
  for (let i = 0; i <= idx; i++) {
    const rolePerms = ROLE_PERMISSIONS[ROLE_HIERARCHY[i]] || [];
    rolePerms.forEach(p => perms.add(p));
  }
  return perms;
}

/**
 * Derive the effective permission set for an actor from their roles array.
 * An actor can hold multiple roles; the union of all permissions applies.
 * @param {string[]} roles
 * @returns {Set<string>}
 */
function derivePermissions(roles = []) {
  const effective = new Set();
  for (const role of roles) {
    for (const perm of expandRolePermissions(role)) {
      effective.add(perm);
    }
  }
  return effective;
}

/**
 * Check if an actor has a specific permission.
 * Checks both the explicit permissions array (JWT-issued) AND derives from roles (authoritative).
 * @param {{ permissions?: string[], roles?: string[] }} actor
 * @param {string} permission
 * @returns {boolean}
 */
function hasPermission(actor, permission) {
  if (!permission) return true;
  if (!actor) return false;
  // Check explicit permissions (as stored in JWT)
  if (Array.isArray(actor.permissions) && actor.permissions.includes(permission)) return true;
  // Derive from roles (authoritative — covers newly granted permissions after token issue)
  const derived = derivePermissions(actor.roles || []);
  return derived.has(permission);
}

/**
 * Check if actor holds at least the specified minimum role level.
 * @param {{ roles?: string[] }} actor
 * @param {string} minimumRole
 * @returns {boolean}
 */
function hasMinimumRole(actor, minimumRole) {
  if (!actor) return false;
  const minIdx = ROLE_HIERARCHY.indexOf(minimumRole);
  if (minIdx === -1) return false;
  return (actor.roles || []).some(r => ROLE_HIERARCHY.indexOf(r) >= minIdx);
}

/**
 * Compute permissions array for a user's roles — used when issuing JWT tokens.
 * @param {string[]} roles
 * @returns {string[]}
 */
function permissionsForRoles(roles = []) {
  return Array.from(derivePermissions(roles));
}

module.exports = {
  hasPermission,
  hasMinimumRole,
  permissionsForRoles,
  expandRolePermissions,
  derivePermissions,
  ROLE_HIERARCHY,
  ROLE_PERMISSIONS
};
