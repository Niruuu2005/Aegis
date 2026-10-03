import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { app } from '../src/app.js';
import { createBrokerClient, Topology } from '@aegis/messaging';
import { CollectorService } from '../src/services/collectorService.js';
import { VaultResolver } from '../src/services/vaultResolver.js';

let server;
let baseUrl;
let mockBroker;
let collectorService;

before(async () => {
  mockBroker = await createBrokerClient({ url: 'amqp://127.0.0.1:59999', inMemoryFallback: true });
  collectorService = new CollectorService(mockBroker);

  app.locals.brokerClient = mockBroker;
  app.locals.collectorService = collectorService;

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

describe('Collector HTTP & Execution Plane Unit Tests', () => {
  test('GET /health/live returns 200 OK with process uptime', async () => {
    const res = await fetch(`${baseUrl}/health/live`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'UP');
    assert.equal(body.service, 'collector');
    assert.ok(typeof body.uptime === 'number');
  });

  test('GET /health/ready returns 200 READY', async () => {
    const res = await fetch(`${baseUrl}/health/ready`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'READY');
    assert.ok(body.metrics);
  });

  test('GET /health/metrics returns Prometheus text format', async () => {
    const res = await fetch(`${baseUrl}/health/metrics`);
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.ok(text.includes('collector_audits_total'));
    assert.ok(text.includes('collector_evidence_total'));
  });

  test('VaultResolver resolves vault:// URI and wipes credentials from memory after execution', async () => {
    let capturedCreds = null;
    const result = await VaultResolver.withEphemeralCredentials('vault://linux/prod/read-only', 'corr-vault-test', async (creds) => {
      capturedCreds = creds;
      assert.ok(creds.username);
      assert.ok(creds.privateKey);
      return 'task-complete';
    });

    assert.equal(result, 'task-complete');
    // Ensure credentials properties were wiped to null
    assert.equal(capturedCreds.username, null);
    assert.equal(capturedCreds.privateKey, null);
  });

  test('VaultResolver rejects invalid non-vault URIs with 400', async () => {
    await assert.rejects(
      async () => {
        await VaultResolver.resolveSecret('http://plaintext/key', 'corr-err');
      },
      (err) => err.status === 400
    );
  });

  test('CollectorService produces Structured Evidence with SHA-256 output integrity hash', async () => {
    const control = {
      controlCode: 'CIS-LNX-SSH-01',
      commandAssertion: 'grep "^PermitRootLogin" /etc/ssh/sshd_config'
    };
    const target = {
      id: '00000000-0000-0000-0000-000000000001',
      osType: 'linux',
      credentialRef: 'vault://linux/prod/read-only'
    };

    const evidence = await collectorService.executeControlInspection({
      jobId: 'job-12345',
      control,
      target,
      correlationId: 'corr-collector-test'
    });

    assert.equal(evidence.jobId, 'job-12345');
    assert.equal(evidence.controlId, 'CIS-LNX-SSH-01');
    assert.equal(evidence.targetId, target.id);
    assert.equal(evidence.status, 'SUCCESS');
    assert.ok(evidence.output.includes('PermitRootLogin no'));
    assert.equal(evidence.exitCode, 0);

    // Verify SHA-256 integrity hash matches output
    const expectedHash = crypto.createHash('sha256').update(evidence.output).digest('hex');
    assert.equal(evidence.sha256, expectedHash);
  });

  test('CollectorService handles full scan job and publishes results to broker', async () => {
    let receivedResults = [];
    await mockBroker.channel.consume(Topology.QUEUE_SCAN_RESULTS, (msg) => {
      receivedResults.push(JSON.parse(msg.content.toString()));
    });

    const job = {
      jobId: 'job-full-scan-99',
      assetId: '11111111-1111-1111-1111-111111111111',
      policyId: '22222222-2222-2222-2222-222222222222',
      correlationId: 'corr-full-scan-test'
    };

    const evidences = await collectorService.handleScanJob(job);
    assert.ok(evidences.length >= 3);

    // Wait for in-memory broker queue drain
    await new Promise(r => setTimeout(r, 50));
    assert.ok(receivedResults.length >= 3);
  });

  test('CollectorService executes Windows control inspection via WinrmAdapter with SHA-256 evidence integrity', async () => {
    const winControl = {
      controlCode: 'CIS-WIN-SEC-01',
      commandAssertion: 'Get-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\System"'
    };
    const winTarget = {
      id: '00000000-0000-0000-0000-000000000002',
      osType: 'windows',
      credentialRef: 'vault://windows/staging/winrm'
    };

    const evidence = await collectorService.executeControlInspection({
      jobId: 'job-win-5678',
      control: winControl,
      target: winTarget,
      correlationId: 'corr-collector-win-test'
    });

    assert.equal(evidence.jobId, 'job-win-5678');
    assert.equal(evidence.controlId, 'CIS-WIN-SEC-01');
    assert.equal(evidence.targetId, winTarget.id);
    assert.equal(evidence.status, 'SUCCESS');
    assert.ok(evidence.output);
    assert.equal(evidence.exitCode, 0);

    const expectedHash = crypto.createHash('sha256').update(evidence.output).digest('hex');
    assert.equal(evidence.sha256, expectedHash);
  });

  test('Requests propagate and return X-Correlation-ID header', async () => {
    const customCorrelation = 'corr-collector-header-4444';
    const res = await fetch(`${baseUrl}/health/live`, {
      headers: { 'X-Correlation-ID': customCorrelation }
    });
    assert.equal(res.headers.get('x-correlation-id'), customCorrelation);
  });
});

