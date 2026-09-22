const assert = require('node:assert/strict');
const test = require('node:test');
const {
  hasPermission,
  hasMinimumRole,
  permissionsForRoles,
  expandRolePermissions,
  derivePermissions,
  ROLE_HIERARCHY,
  ROLE_PERMISSIONS
} = require('../../apps/api-server/src/rbac');

test('RBAC - role hierarchy ordering is correct', () => {
  assert.deepEqual(ROLE_HIERARCHY, [
    'Viewer',
    'Auditor',
    'Asset Owner',
    'Risk Approver',
    'Security Admin',
    'Platform Admin'
  ]);
});

test('RBAC - Viewer only expands to Viewer permissions', () => {
  const viewerPerms = expandRolePermissions('Viewer');
  assert.ok(viewerPerms.has('asset.read'));
  assert.ok(viewerPerms.has('audit.read'));
  assert.ok(!viewerPerms.has('asset.write'));
  assert.ok(!viewerPerms.has('policy.create'));
  assert.ok(!viewerPerms.has('admin.manage_users'));
});

test('RBAC - Security Admin inherits Viewer, Asset Owner, Auditor, Risk Approver permissions', () => {
  const secAdminPerms = expandRolePermissions('Security Admin');
  // From Viewer
  assert.ok(secAdminPerms.has('asset.read'));
  assert.ok(secAdminPerms.has('finding.read'));
  // From Asset Owner
  assert.ok(secAdminPerms.has('asset.write'));
  assert.ok(secAdminPerms.has('exception.request'));
  // From Auditor
  assert.ok(secAdminPerms.has('policy.read'));
  assert.ok(secAdminPerms.has('report.generate'));
  // From Risk Approver
  assert.ok(secAdminPerms.has('exception.approve'));
  assert.ok(secAdminPerms.has('scan.run'));
  // From Security Admin
  assert.ok(secAdminPerms.has('policy.create'));
  assert.ok(secAdminPerms.has('asset.decommission'));
  // Does NOT have Platform Admin unique perms
  assert.ok(!secAdminPerms.has('admin.manage_users'));
});

test('RBAC - Platform Admin inherits all permissions across all roles', () => {
  const adminPerms = expandRolePermissions('Platform Admin');
  for (const role of ROLE_HIERARCHY) {
    for (const p of ROLE_PERMISSIONS[role]) {
      assert.ok(adminPerms.has(p), `Platform Admin should inherit ${p} from ${role}`);
    }
  }
});

test('RBAC - derivePermissions aggregates multiple roles', () => {
  const perms = derivePermissions(['Viewer', 'Auditor']);
  assert.ok(perms.has('asset.read'));
  assert.ok(perms.has('policy.read'));
  assert.ok(!perms.has('asset.write'));
  assert.ok(!perms.has('policy.create'));
});

test('RBAC - hasPermission validates both explicit and derived permissions', () => {
  // Explicit permission array in JWT
  assert.ok(hasPermission({ permissions: ['custom.perm'] }, 'custom.perm'));
  assert.ok(!hasPermission({ permissions: ['custom.perm'] }, 'other.perm'));

  // Derived from role without explicit permissions array
  const secAdmin = { roles: ['Security Admin'] };
  assert.ok(hasPermission(secAdmin, 'scan.run'));
  assert.ok(hasPermission(secAdmin, 'asset.write'));
  assert.ok(hasPermission(secAdmin, 'policy.create'));
  assert.ok(!hasPermission(secAdmin, 'admin.manage_users'));

  // Unknown role or null actor
  assert.ok(!hasPermission(null, 'asset.read'));
  assert.ok(!hasPermission({ roles: ['Anonymous'] }, 'asset.read'));
  assert.ok(hasPermission({ roles: ['Viewer'] }, null));
});

test('RBAC - hasMinimumRole checks hierarchical seniority', () => {
  const viewer = { roles: ['Viewer'] };
  const approver = { roles: ['Risk Approver'] };
  const admin = { roles: ['Platform Admin'] };

  assert.ok(hasMinimumRole(viewer, 'Viewer'));
  assert.ok(!hasMinimumRole(viewer, 'Asset Owner'));

  assert.ok(hasMinimumRole(approver, 'Viewer'));
  assert.ok(hasMinimumRole(approver, 'Auditor'));
  assert.ok(hasMinimumRole(approver, 'Risk Approver'));
  assert.ok(!hasMinimumRole(approver, 'Security Admin'));

  assert.ok(hasMinimumRole(admin, 'Platform Admin'));
  assert.ok(hasMinimumRole(admin, 'Viewer'));
  assert.ok(!hasMinimumRole(null, 'Viewer'));
  assert.ok(!hasMinimumRole(admin, 'NonExistentRole'));
});

test('RBAC - permissionsForRoles returns complete unique list', () => {
  const list = permissionsForRoles(['Asset Owner']);
  assert.ok(Array.isArray(list));
  assert.ok(list.includes('asset.read'));
  assert.ok(list.includes('asset.write'));
  // Unique
  assert.equal(new Set(list).size, list.length);
});
