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

describe('Assessment Service HTTP & Contract Unit Tests', () => {
  test('GET /health/live returns 200 OK with process uptime', async () => {
    const res = await fetch(`${baseUrl}/health/live`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'UP');
    assert.equal(body.service, 'assessment-service');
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
    const res = await fetch(`${baseUrl}/api/v1/invalid-assessment-route`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.status, 404);
    assert.equal(body.title, 'Resource Not Found');
    assert.ok(body.detail.includes('/api/v1/invalid-assessment-route'));
  });

  test('POST /api/v1/scans rejects missing assetId with 400 validation error', async () => {
    const res = await fetch(`${baseUrl}/api/v1/scans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        policyId: '00000000-0000-0000-0000-000000000001'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.equal(body.title, 'Validation Error');
    assert.ok(body.detail.includes('assetId is required'));
  });

  test('POST /api/v1/scans rejects missing policyId with 400 validation error', async () => {
    const res = await fetch(`${baseUrl}/api/v1/scans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assetId: '00000000-0000-0000-0000-000000000001'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.equal(body.title, 'Validation Error');
    assert.ok(body.detail.includes('policyId is required'));
  });

  test('GET /api/v1/scans/:id rejects invalid UUID with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/scans/invalid-scan-uuid`);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.equal(body.title, 'Invalid Identifier');
  });

  test('POST /api/v1/scans/:id/cancel rejects invalid UUID with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/scans/invalid-scan-uuid/cancel`, {
      method: 'POST'
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.equal(body.title, 'Invalid Identifier');
  });

  test('POST /api/v1/schedules rejects bad cron syntax with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/schedules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad Schedule',
        cronExpression: 'bad cron expr',
        policyId: '00000000-0000-0000-0000-000000000001'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.title, 'Invalid Cron Expression');
  });

  test('POST /api/v1/schedules creates schedule and GET /api/v1/schedules lists it', async () => {
    const res = await fetch(`${baseUrl}/api/v1/schedules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Weekly Security Audit',
        cronExpression: '0 0 * * 0',
        policyId: '00000000-0000-0000-0000-000000000001',
        networkZone: 'dmz'
      })
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.ok(body.data?.id);
    assert.equal(body.data?.name, 'Weekly Security Audit');

    const listRes = await fetch(`${baseUrl}/api/v1/schedules`);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.ok(Array.isArray(listBody.data));
    assert.ok(listBody.data.some(s => s.id === body.data.id));

    // Clean up
    await fetch(`${baseUrl}/api/v1/schedules/${body.data.id}`, { method: 'DELETE' });
  });

  test('Requests propagate and return X-Correlation-ID header', async () => {
    const customCorrelation = 'corr-assessment-test-9999';
    const res = await fetch(`${baseUrl}/health/live`, {
      headers: { 'X-Correlation-ID': customCorrelation }
    });
    assert.equal(res.headers.get('x-correlation-id'), customCorrelation);
  });
});
