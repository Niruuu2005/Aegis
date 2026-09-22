const assert = require('node:assert/strict');
const test = require('node:test');
const {
  assertAssetAccess,
  assertFindingAccess,
  assetScopeFilter,
  findingScopeFilter
} = require('../../apps/api-server/src/object-access');

const admin = { id: '1', roles: ['Security Admin'], permissions: [] };
const ownerA = { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001', roles: ['Asset Owner'], permissions: [] };
const ownerB = { id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001', roles: ['Asset Owner'], permissions: [] };
const auditor = { id: '2', roles: ['Auditor'], permissions: [] };
const approver = { id: 'cccccccccccccccccccccccccccccccccccc', roles: ['Risk Approver'], permissions: [] };

test('admin and auditor can read any asset', () => {
  const asset = { owner_user_id: ownerB.id };
  assert.doesNotThrow(() => assertAssetAccess(admin, asset, 'read'));
  assert.doesNotThrow(() => assertAssetAccess(auditor, asset, 'read'));
});

test('asset owner cannot read other owners assets', () => {
  const asset = { owner_user_id: ownerB.id, fallback_owner_user_id: null };
  assert.throws(() => assertAssetAccess(ownerA, asset, 'read'), /object access denied/);
});

test('asset owner can read owned or fallback assets', () => {
  assert.doesNotThrow(() => assertAssetAccess(ownerA, { owner_user_id: ownerA.id }, 'read'));
  assert.doesNotThrow(() => assertAssetAccess(ownerA, {
    owner_user_id: ownerB.id,
    fallback_owner_user_id: ownerA.id
  }, 'read'));
});

test('tenant mismatch denies access even to unrestricted roles', () => {
  assert.throws(
    () => assertAssetAccess({
      ...admin,
      tenant_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001'
    }, {
      owner_user_id: ownerB.id,
      tenant_id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001'
    }, 'read'),
    /object access denied/
  );
});

test('legacy objects without tenant metadata remain compatible', () => {
  assert.doesNotThrow(() => assertAssetAccess({
    ...admin,
    tenant_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0001'
  }, { owner_user_id: ownerB.id }, 'read'));
});

test('finding scope SQL empty for admin', () => {
  const scope = findingScopeFilter(admin, 1);
  assert.equal(scope.sql, '');
});

test('asset scope SQL scopes owners', () => {
  const scope = assetScopeFilter(ownerA, 3);
  assert.match(scope.sql, /owner_user_id = \$3/);
  assert.deepEqual(scope.values, [ownerA.id]);
});

test('finding owner isolation', () => {
  assert.throws(
    () => assertFindingAccess(ownerA, { owner_user_id: ownerB.id }, 'read'),
    /object access denied/
  );
});

test('risk approver cannot read unrelated open finding', () => {
  assert.throws(
    () => assertFindingAccess(approver, { owner_user_id: ownerB.id, status: 'open' }, 'read'),
    /object access denied/
  );
});

test('risk approver can read assigned or exception findings', () => {
  assert.doesNotThrow(() => assertFindingAccess(approver, {
    owner_user_id: approver.id,
    status: 'open'
  }, 'read'));
  assert.doesNotThrow(() => assertFindingAccess(approver, {
    owner_user_id: ownerB.id,
    status: 'exception_requested'
  }, 'read'));
});

test('approver finding scope SQL is not unrestricted', () => {
  const scope = findingScopeFilter(approver, 1);
  assert.match(scope.sql, /exception_requests|exception_requested/);
  assert.deepEqual(scope.values, [approver.id]);
});
