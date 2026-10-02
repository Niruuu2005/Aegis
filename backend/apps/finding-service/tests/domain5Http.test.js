import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../src/app.js';
import { createBrokerClient } from '@aegis/messaging';
import crypto from 'node:crypto';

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

describe('Domain 5 HTTP Endpoint Contract & Routing Tests', () => {
  const testAssetId = crypto.randomUUID();
  let createdSuppressionId;
  let createdKernelEventId;

  test('POST /api/v1/findings/suppressions creates suppression rule (201)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/findings/suppressions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Correlation-ID': 'corr-http-suppress-create'
      },
      body: JSON.stringify({
        name: 'HTTP Test Suppression',
        control_id: 'CIS-1.1.1',
        asset_id: testAssetId,
        evidence_pattern: 'cramfs',
        justification: 'Legacy filesystem needed for test',
        created_by: 'SecOps-Tester',
        duration_days: 45
      })
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.ok(body.data?.id);
    assert.equal(body.data.name, 'HTTP Test Suppression');
    createdSuppressionId = body.data.id;
  });

  test('GET /api/v1/findings/suppressions lists suppression rules (200)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/findings/suppressions?asset_id=${testAssetId}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.data));
    assert.ok(body.data.length >= 1);
  });

  test('GET /api/v1/findings/suppressions/:id returns suppression details (200)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/findings/suppressions/${createdSuppressionId}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.id, createdSuppressionId);
  });

  test('DELETE /api/v1/findings/suppressions/:id deactivates rule (200)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/findings/suppressions/${createdSuppressionId}`, {
      method: 'DELETE'
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.is_active, false);
  });

  test('POST /api/v1/drift/events/kernel records kernel file drift event (201)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/drift/events/kernel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        asset_id: testAssetId,
        file_path: '/etc/sudoers',
        syscall: 'chmod',
        process_name: 'chmod',
        process_pid: 8812,
        user_id: 1000,
        before_content: '%wheel ALL=(ALL) ALL',
        after_content: '%wheel ALL=(ALL) NOPASSWD: ALL'
      })
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.ok(body.data?.id);
    assert.equal(body.data.severity, 'CRITICAL');
    assert.equal(body.data.alertTriggered, true);
    createdKernelEventId = body.data.id;
  });

  test('GET /api/v1/drift/events/kernel lists recorded kernel events (200)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/drift/events/kernel?asset_id=${testAssetId}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.data));
    assert.ok(body.data.length >= 1);
  });

  test('GET /api/v1/drift/events/kernel/:id retrieves specific event (200)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/drift/events/kernel/${createdKernelEventId}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.id, createdKernelEventId);
    assert.equal(body.data.file_path, '/etc/sudoers');
  });

  test('POST /api/v1/drift/baselines/discover reverse-engineers golden baseline (201)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/drift/baselines/discover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        asset_id: testAssetId,
        reference_target: { hostname: 'master-bastion.corp', osType: 'ubuntu-22.04' },
        raw_state: {
          PermitRootLogin: 'no',
          'net.ipv4.ip_forward': '0'
        },
        benchmark_type: 'CIS'
      })
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.ok(body.data?.baselineSnapshotId);
    assert.ok(body.data?.stateHash);
    assert.equal(body.data.totalDiscoveredControls, 2);
    assert.ok(body.data.policyDraft);
  });

  test('GET /api/v1/drift/baselines lists discovered golden baselines (200)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/drift/baselines`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.data));
    assert.ok(body.data.length >= 1);
  });

  test('POST /api/v1/findings/attack-paths/evaluate returns attack path analysis (200)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/findings/attack-paths/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assetId: testAssetId,
        assetMetadata: {
          hostname: 'public-lb.corp',
          ip: '203.0.113.195',
          exposureLevel: 'internet_facing',
          networkZone: 'dmz'
        },
        cveList: [{ id: 'CVE-2023-38408', cvss: 9.8 }],
        iamRoles: [{ name: 'AdministratorAccess' }]
      })
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.data?.evaluationId);
    assert.ok(typeof body.data.blastRadiusScore === 'number');
    assert.ok(body.data.attackPathGraph?.nodes);
  });

  test('GET /api/v1/findings/assets/:id/attack-paths retrieves asset attack path (200)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/findings/assets/${testAssetId}/attack-paths`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.data);
    assert.equal(body.data.asset_id, testAssetId);
  });
});
