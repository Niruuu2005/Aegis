import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../src/app.js';
import { createBrokerClient } from '@aegis/messaging';

let server;
let baseUrl;
let mockBroker;

before(async () => {
  mockBroker = await createBrokerClient({ url: 'amqp://127.0.0.1:59999', inMemoryFallback: true });
  app.locals.brokerClient = mockBroker;

  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  if (mockBroker) await mockBroker.close();
  await new Promise((resolve) => server.close(resolve));
});

describe('Finding Service HTTP & API Unit Tests', () => {
  test('GET /health/live returns 200 OK with process uptime', async () => {
    const res = await fetch(`${baseUrl}/health/live`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'UP');
    assert.equal(body.service, 'finding-service');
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
    const res = await fetch(`${baseUrl}/api/v1/invalid-finding-route`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.status, 404);
    assert.equal(body.title, 'Resource Not Found');
    assert.ok(body.detail.includes('/api/v1/invalid-finding-route'));
  });

  test('POST /api/v1/findings/evaluate validates required assetId', async () => {
    const res = await fetch(`${baseUrl}/api/v1/findings/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        control: { id: 'CIS-1.1' },
        policyVersionId: '00000000-0000-0000-0000-000000000001'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.title, 'Validation Error');
    assert.ok(body.detail.includes('assetId'));
  });

  test('POST /api/v1/findings/evaluate validates required control', async () => {
    const res = await fetch(`${baseUrl}/api/v1/findings/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assetId: '00000000-0000-0000-0000-000000000001',
        policyVersionId: '00000000-0000-0000-0000-000000000001'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.title, 'Validation Error');
    assert.ok(body.detail.includes('control'));
  });

  test('GET /api/v1/findings/:id rejects invalid UUID with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/findings/not-a-valid-uuid`);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.equal(body.title, 'Invalid Finding ID');
  });

  test('POST /api/v1/exceptions validates required fields', async () => {
    const res = await fetch(`${baseUrl}/api/v1/exceptions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        finding_id: '00000000-0000-0000-0000-000000000001'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.ok(body.detail.includes('requested_by'));
  });

  test('POST /api/v1/exceptions/:id/approve rejects invalid UUID', async () => {
    const res = await fetch(`${baseUrl}/api/v1/exceptions/not-uuid/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        approved_by: 'lead_auditor'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.title, 'Invalid Exception ID');
  });

  test('GET /api/v1/assets/:id/drift rejects invalid UUID', async () => {
    const res = await fetch(`${baseUrl}/api/v1/drift/assets/bad-uuid/drift`);
    assert.equal(res.status, 400);
  });

  test('Requests propagate and return X-Correlation-ID header', async () => {
    const customCorrelation = 'corr-finding-test-7777';
    const res = await fetch(`${baseUrl}/health/live`, {
      headers: { 'X-Correlation-ID': customCorrelation }
    });
    assert.equal(res.headers.get('x-correlation-id'), customCorrelation);
  });
});
