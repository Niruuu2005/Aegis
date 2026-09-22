const assert = require('node:assert/strict');
const test = require('node:test');
const { issueToken, verifyToken } = require('../../apps/api-server/src/auth');

test('JWT key rotation - verifies token under active key and retains grace window for previous key', () => {
  const user = {
    id: '11111111-1111-1111-1111-111111111111',
    username: 'secops.lead',
    roles: ['Security Admin'],
    permissions: ['policy.publish', 'scan.run']
  };

  // Initial config with secret A
  const configA = {
    jwtIssuer: 'scm-test',
    jwtSecret: 'secret-key-alpha-version-1',
    jwtSecretCurrent: 'secret-key-alpha-version-1',
    jwtSecretPrevious: null,
    jwtAccessTokenTtlSeconds: 3600
  };

  const tokenFromA = issueToken(user, configA);
  assert.ok(tokenFromA);

  // Parse header to confirm kid is present
  const header = JSON.parse(Buffer.from(tokenFromA.split('.')[0], 'base64url').toString('utf8'));
  assert.equal(header.kid, 'current');
  assert.equal(header.alg, 'HS256');

  // Verify under configA
  const verifiedA = verifyToken(tokenFromA, configA);
  assert.ok(verifiedA);
  assert.equal(verifiedA.sub, user.id);
  assert.equal(verifiedA.username, 'secops.lead');

  // Key rotation occurs: new secret B becomes current, secret A moves to previous
  const configB = {
    jwtIssuer: 'scm-test',
    jwtSecret: 'secret-key-beta-version-2',
    jwtSecretCurrent: 'secret-key-beta-version-2',
    jwtSecretPrevious: 'secret-key-alpha-version-1',
    jwtAccessTokenTtlSeconds: 3600
  };

  // Existing token issued under A MUST still verify during the rotation grace window!
  const verifiedGrace = verifyToken(tokenFromA, configB);
  assert.ok(verifiedGrace, 'Token issued under old secret should verify with jwtSecretPrevious');
  assert.equal(verifiedGrace.sub, user.id);

  // New tokens issued under configB use secret B
  const tokenFromB = issueToken(user, configB);
  const verifiedB = verifyToken(tokenFromB, configB);
  assert.ok(verifiedB);

  // An expired grace window (secret A removed entirely) should reject tokenFromA
  const configC = {
    jwtIssuer: 'scm-test',
    jwtSecret: 'secret-key-beta-version-2',
    jwtSecretCurrent: 'secret-key-beta-version-2',
    jwtSecretPrevious: null,
    jwtAccessTokenTtlSeconds: 3600
  };
  const verifiedExpired = verifyToken(tokenFromA, configC);
  assert.equal(verifiedExpired, null, 'Token should fail verification once old secret is purged');

  // Legacy single secret config (without jwtSecretCurrent) still works seamlessly
  const configLegacy = {
    jwtIssuer: 'scm-test',
    jwtSecret: 'legacy-single-secret',
    jwtAccessTokenTtlSeconds: 3600
  };
  const legacyToken = issueToken(user, configLegacy);
  const legacyVerified = verifyToken(legacyToken, configLegacy);
  assert.ok(legacyVerified);
});
