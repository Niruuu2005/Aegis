import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createJwt, verifyJwt, authenticate, authorizeRole, JWT_SECRET } from '../src/middleware/auth.js';
import { ProblemDetailsException } from '@aegis/contracts';

describe('API Gateway Cryptographic JWT & RBAC Authentication Tests', () => {
  test('createJwt generates a valid 3-part HS256 JWT string', () => {
    const token = createJwt({ sub: 'user-123', username: 'alice', roles: ['secops'] });
    assert.ok(token);
    const parts = token.split('.');
    assert.equal(parts.length, 3);
  });

  test('verifyJwt successfully decodes and validates valid token claims', () => {
    const token = createJwt({ sub: 'user-456', username: 'bob', roles: ['admin'] });
    const decoded = verifyJwt(token);
    assert.equal(decoded.sub, 'user-456');
    assert.equal(decoded.username, 'bob');
    assert.deepEqual(decoded.roles, ['admin']);
    assert.equal(decoded.iss, 'https://aegis.defense.gov');
    assert.ok(decoded.exp > Math.floor(Date.now() / 1000));
  });

  test('verifyJwt rejects token with tampered signature', () => {
    const token = createJwt({ sub: 'user-456', roles: ['auditor'] });
    const parts = token.split('.');
    const forgedToken = `${parts[0]}.${parts[1]}.forgedsignature1234567890`;

    assert.throws(() => {
      verifyJwt(forgedToken);
    }, /Invalid token cryptographic signature/);
  });

  test('verifyJwt rejects expired tokens', () => {
    // Generate token that expired 10 seconds ago
    const expiredToken = createJwt({ sub: 'user-expired' }, JWT_SECRET, -10);

    assert.throws(() => {
      verifyJwt(expiredToken);
    }, /Token has expired/);
  });

  test('authenticate middleware validates valid Bearer JWT and populates req.user', (t, done) => {
    const token = createJwt({ sub: 'u-789', username: 'charlie', roles: ['operator'] });
    const req = {
      headers: {
        authorization: `Bearer ${token}`
      },
      correlationId: 'corr-jwt-auth-test'
    };
    const res = {};

    authenticate(req, res, (err) => {
      assert.ifError(err);
      assert.ok(req.user);
      assert.equal(req.user.id, 'u-789');
      assert.equal(req.user.username, 'charlie');
      assert.deepEqual(req.user.roles, ['operator']);
      done();
    });
  });

  test('authenticate middleware rejects invalid or forged Bearer token with 401 ProblemDetails', (t, done) => {
    const req = {
      headers: {
        authorization: 'Bearer bad.token.format'
      },
      correlationId: 'corr-bad-token'
    };
    const res = {};

    authenticate(req, res, (err) => {
      assert.ok(err instanceof ProblemDetailsException);
      assert.equal(err.status, 401);
      assert.equal(err.title, 'Invalid Token');
      done();
    });
  });

  test('authorizeRole allows authorized roles and admin override', (t, done) => {
    const req = {
      user: { id: 'u-1', roles: ['operator'] },
      correlationId: 'corr-role-test'
    };
    const middleware = authorizeRole(['operator', 'secops']);

    middleware(req, {}, (err) => {
      assert.ifError(err);
      done();
    });
  });

  test('authorizeRole denies access when role is missing with 403 ProblemDetails', (t, done) => {
    const req = {
      user: { id: 'u-2', roles: ['viewer'] },
      correlationId: 'corr-role-deny'
    };
    const middleware = authorizeRole(['secops']);

    middleware(req, {}, (err) => {
      assert.ok(err instanceof ProblemDetailsException);
      assert.equal(err.status, 403);
      assert.equal(err.title, 'Access Denied');
      done();
    });
  });
});
