import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../src/app.js';

let server;
let baseUrl;

before((t, done) => {
  server = http.createServer(app);
  server.listen(0, '127.0.0.1', () => {
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;
    done();
  });
});

after((t, done) => {
  server.close(done);
});

describe('Policy Service HTTP & Contract Unit Tests', () => {
  test('GET /health/live returns 200 OK with process uptime', async () => {
    const res = await fetch(`${baseUrl}/health/live`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'UP');
    assert.equal(body.service, 'policy-service');
    assert.ok(typeof body.uptime === 'number');
  });

  test('GET /health/metrics returns Prometheus text format', async () => {
    const res = await fetch(`${baseUrl}/health/metrics`);
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.ok(text.includes('process_uptime_seconds'));
    assert.ok(text.includes('memory_usage_bytes'));
  });

  test('GET non-existent route returns RFC 7807 problem details', async () => {
    const res = await fetch(`${baseUrl}/api/v1/invalid-policy-route`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.status, 404);
    assert.equal(body.title, 'Resource Not Found');
    assert.ok(body.detail.includes('/api/v1/invalid-policy-route'));
  });

  test('POST /api/v1/policies rejects missing name with 400 validation error', async () => {
    const res = await fetch(`${baseUrl}/api/v1/policies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'cis-custom-linux',
        targetPlatform: 'linux'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.equal(body.title, 'Validation Error');
    assert.ok(body.detail.includes('Policy name is required'));
  });

  test('POST /api/v1/policies rejects missing code with 400 validation error', async () => {
    const res = await fetch(`${baseUrl}/api/v1/policies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Custom Hardening',
        targetPlatform: 'linux'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.ok(body.detail.includes('Policy code is required'));
  });

  test('POST /api/v1/policies rejects invalid platform with 400 validation error', async () => {
    const res = await fetch(`${baseUrl}/api/v1/policies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Custom Hardening',
        code: 'cis-custom-unknown',
        targetPlatform: 'mainframe'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.ok(body.detail.includes('targetPlatform must be one of'));
  });

  test('POST /api/v1/policies/:id/versions rejects invalid semver format with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/policies/00000000-0000-0000-0000-000000000001/versions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        version: 'beta-release-invalid'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.equal(body.title, 'Invalid Version Format');
  });

  test('GET /api/v1/policies/:id rejects invalid UUID with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/policies/not-a-valid-uuid`);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.equal(body.title, 'Invalid Identifier');
  });

  test('Requests propagate and return X-Correlation-ID header', async () => {
    const customCorrelation = 'corr-policy-test-7777';
    const res = await fetch(`${baseUrl}/health/live`, {
      headers: { 'X-Correlation-ID': customCorrelation }
    });
    assert.equal(res.headers.get('x-correlation-id'), customCorrelation);
  });
});
