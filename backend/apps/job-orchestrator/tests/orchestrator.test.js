import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../src/app.js';
import { createBrokerClient } from '@aegis/messaging';
import { OrchestratorService } from '../src/services/orchestratorService.js';

let server;
let baseUrl;
let mockBroker;
let orchestratorService;

before(async () => {
  mockBroker = await createBrokerClient({ url: 'amqp://127.0.0.1:59999', inMemoryFallback: true });
  orchestratorService = new OrchestratorService(mockBroker);
  await orchestratorService.start();

  app.locals.brokerClient = mockBroker;
  app.locals.orchestratorService = orchestratorService;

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
  if (orchestratorService) await orchestratorService.stop();
  if (mockBroker) await mockBroker.close();
  await new Promise((resolve) => server.close(resolve));
});

describe('Job Orchestrator HTTP & Service Unit Tests', () => {
  test('GET /health/live returns 200 OK with process uptime', async () => {
    const res = await fetch(`${baseUrl}/health/live`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'UP');
    assert.equal(body.service, 'job-orchestrator');
    assert.ok(typeof body.uptime === 'number');
  });

  test('GET /health/ready returns 200 READY with consumer active check', async () => {
    const res = await fetch(`${baseUrl}/health/ready`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'READY');
    assert.equal(body.checks.consumer, 'ACTIVE');
  });

  test('GET /health/metrics returns Prometheus text format', async () => {
    const res = await fetch(`${baseUrl}/health/metrics`);
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.ok(text.includes('active_job_leases_count'));
    assert.ok(text.includes('process_uptime_seconds'));
  });

  test('Orchestrator leases valid scan job and tracks active lease', async () => {
    const jobPayload = {
      jobId: '00000000-0000-0000-0000-000000000001',
      assetId: '11111111-1111-1111-1111-111111111111',
      policyId: '22222222-2222-2222-2222-222222222222',
      correlationId: 'corr-orchestrator-test-1'
    };

    const lease = await orchestratorService.handleJob(jobPayload);
    assert.equal(lease.jobId, jobPayload.jobId);
    assert.equal(lease.assetId, jobPayload.assetId);

    const metrics = orchestratorService.getMetrics();
    assert.equal(metrics.activeLeasesCount, 1);

    // Release lease
    const released = orchestratorService.releaseLease(jobPayload.jobId);
    assert.equal(released, true);
    assert.equal(orchestratorService.getMetrics().activeLeasesCount, 0);
  });

  test('Orchestrator rejects invalid job payload missing required IDs', async () => {
    await assert.rejects(
      async () => {
        await orchestratorService.handleJob({ jobId: 'job-without-asset' });
      },
      /Invalid job payload/
    );
  });

  test('Requests propagate and return X-Correlation-ID header', async () => {
    const customCorrelation = 'corr-orchestrator-test-7777';
    const res = await fetch(`${baseUrl}/health/live`, {
      headers: { 'X-Correlation-ID': customCorrelation }
    });
    assert.equal(res.headers.get('x-correlation-id'), customCorrelation);
  });
});
