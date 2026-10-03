import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../src/app.js';
import { RemediationStatus, RemediationStrategy } from '@aegis/contracts';
import { createBrokerClient } from '@aegis/messaging';

import { pool } from '../src/db/index.js';

describe('Remediation Service Unit & HTTP Contract Test Suite', () => {
  let server;
  let baseUrl;
  let testPlanId;
  let broker;

  before(async () => {
    try {
      const { query } = await import('../src/db/index.js');
      await query('DELETE FROM remediation_freeze_windows WHERE name LIKE $1', ['%Freeze%']);
    } catch {}
    broker = await createBrokerClient({ inMemoryFallback: true });
    app.locals.brokerClient = broker;

    await new Promise((resolve) => {
      server = http.createServer(app).listen(0, '127.0.0.1', () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    try {
      const { query } = await import('../src/db/index.js');
      await query('DELETE FROM remediation_freeze_windows WHERE name LIKE $1', ['%Freeze%']);
    } catch {}
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (broker && typeof broker.close === 'function') {
      await broker.close();
    }
    if (pool && typeof pool.end === 'function') {
      await pool.end();
    }
  });

  test('GET /health/live returns 200 OK with process uptime', async () => {
    const res = await fetch(`${baseUrl}/health/live`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, 'UP');
    assert.equal(data.service, 'remediation-service');
    assert.ok(typeof data.uptime === 'number');
  });

  test('GET /health/ready returns 200 with readiness checks', async () => {
    const res = await fetch(`${baseUrl}/health/ready`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.service, 'remediation-service');
    assert.ok(data.checks);
  });

  test('GET /health/metrics returns Prometheus text format', async () => {
    const res = await fetch(`${baseUrl}/health/metrics`);
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.ok(text.includes('process_uptime_seconds'));
    assert.ok(text.includes('memory_usage_bytes'));
  });

  test('POST /api/v1/remediations/plans rejects missing title with RFC 7807 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/remediations/plans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assetId: '00000000-0000-0000-0000-000000000001',
        findingIds: ['11111111-1111-1111-1111-111111111111']
      })
    });
    assert.equal(res.status, 400);
    const problem = await res.json();
    assert.equal(problem.status, 400);
    assert.ok(problem.detail.includes('Plan title is required'));
  });

  test('POST /api/v1/remediations/plans rejects invalid asset UUID with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/remediations/plans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Fix SSH Permissions',
        assetId: 'not-a-valid-uuid',
        findingIds: ['11111111-1111-1111-1111-111111111111']
      })
    });
    assert.equal(res.status, 400);
    const problem = await res.json();
    assert.ok(problem.detail.includes('valid asset UUID is required'));
  });

  test('POST /api/v1/remediations/plans creates plan, generates rollback script, and pre-flight hash', async () => {
    const payload = {
      title: 'Automated Hardening: Disable SSH Root Login',
      description: 'Applies PermitRootLogin no across audit target',
      assetId: '00000000-0000-0000-0000-000000000001',
      findingIds: ['11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222'],
      strategy: RemediationStrategy.BASH,
      playbookContent: '#!/bin/bash\necho "PermitRootLogin no" > /etc/ssh/sshd_config.d/01-cis.conf',
      requiresApproval: true
    };

    const res = await fetch(`${baseUrl}/api/v1/remediations/plans`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-Correlation-ID': 'corr-rem-create-test'
      },
      body: JSON.stringify(payload)
    });

    assert.equal(res.status, 201);
    assert.equal(res.headers.get('x-correlation-id'), 'corr-rem-create-test');

    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(body.data.id);
    testPlanId = body.data.id;
    assert.equal(body.data.status, RemediationStatus.APPROVAL_PENDING);
    assert.equal(body.data.strategy, 'BASH');
    assert.ok(body.data.inverse_rollback_script);
    assert.ok(body.data.preflight_snapshot_hash);
  });

  test('GET /api/v1/remediations/plans returns paginated list of plans', async () => {
    const res = await fetch(`${baseUrl}/api/v1/remediations/plans`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data));
    assert.ok(body.data.length >= 1);
  });

  test('GET /api/v1/remediations/plans/:id returns specific plan', async () => {
    const res = await fetch(`${baseUrl}/api/v1/remediations/plans/${testPlanId}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.id, testPlanId);
  });

  test('POST /api/v1/remediations/plans/:id/execute rejects unapproved plan', async () => {
    const res = await fetch(`${baseUrl}/api/v1/remediations/plans/${testPlanId}/execute`, {
      method: 'POST',
      headers: { 'x-bypass-freeze': 'true' }
    });
    assert.equal(res.status, 409);
    const problem = await res.json();
    assert.ok(problem.detail.includes('must be APPROVED first'));
  });

  test('POST /api/v1/remediations/plans/:id/approve transitions plan to APPROVED', async () => {
    const res = await fetch(`${baseUrl}/api/v1/remediations/plans/${testPlanId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvedBy: 'SecOps-Officer-Alice' })
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.status, RemediationStatus.APPROVED);
    assert.equal(body.data.approved_by, 'SecOps-Officer-Alice');
  });

  test('POST /api/v1/remediations/plans/:id/execute transitions approved plan to EXECUTING', async () => {
    const res = await fetch(`${baseUrl}/api/v1/remediations/plans/${testPlanId}/execute`, {
      method: 'POST',
      headers: { 'x-bypass-freeze': 'true' }
    });
    assert.equal(res.status, 202);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.status, RemediationStatus.EXECUTING);
  });

  test('POST /api/v1/remediations/plans/:id/rollback triggers rollback and transitions to ROLLED_BACK', async () => {
    const res = await fetch(`${baseUrl}/api/v1/remediations/plans/${testPlanId}/rollback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Simulated post-change compliance test failure' })
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.status, RemediationStatus.ROLLED_BACK);
  });
});
