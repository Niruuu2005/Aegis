import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../src/app.js';

let gatewayServer;
let gatewayUrl;

let mockAssetServer;
let mockAssetUrl;

let mockPolicyServer;
let mockPolicyUrl;

let mockAssessmentServer;
let mockAssessmentUrl;

let mockFindingServer;
let mockFindingUrl;

let mockAuditServer;
let mockAuditUrl;

before((t, done) => {
  // 1. Start mock asset-service
  mockAssetServer = http.createServer((req, res) => {
    if (req.url === '/health/live') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ status: 'UP', service: 'asset-service' }));
    }

    if (req.url.startsWith('/api/v1/assets')) {
      const correlation = req.headers['x-correlation-id'];
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'X-Correlation-ID': correlation || 'none'
      });
      return res.end(JSON.stringify({
        success: true,
        data: [{ id: 'mock-asset-1', hostname: 'linux-mock-01' }],
        receivedCorrelationId: correlation
      }));
    }

    res.writeHead(404);
    res.end();
  });

  // 2. Start mock policy-service
  mockPolicyServer = http.createServer((req, res) => {
    if (req.url === '/health/live') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ status: 'UP', service: 'policy-service' }));
    }

    if (req.url.startsWith('/api/v1/policies')) {
      const correlation = req.headers['x-correlation-id'];
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'X-Correlation-ID': correlation || 'none'
      });
      return res.end(JSON.stringify({
        success: true,
        data: [{ id: 'mock-policy-1', name: 'CIS Linux Server Benchmark' }],
        receivedCorrelationId: correlation
      }));
    }

    if (req.url.startsWith('/api/v1/compliance/matrix')) {
      const correlation = req.headers['x-correlation-id'];
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'X-Correlation-ID': correlation || 'none'
      });
      return res.end(JSON.stringify({
        success: true,
        data: { frameworks: [{ name: 'CIS', version: 'v8', compliance_percentage: 100.0 }] },
        receivedCorrelationId: correlation
      }));
    }

    res.writeHead(404);
    res.end();
  });

  // 3. Start mock assessment-service
  mockAssessmentServer = http.createServer((req, res) => {
    if (req.url === '/health/live') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ status: 'UP', service: 'assessment-service' }));
    }

    if (req.url.startsWith('/api/v1/scans')) {
      const correlation = req.headers['x-correlation-id'];
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'X-Correlation-ID': correlation || 'none'
      });
      return res.end(JSON.stringify({
        success: true,
        data: [{ id: 'mock-scan-job-1', status: 'QUEUED' }],
        receivedCorrelationId: correlation
      }));
    }

    res.writeHead(404);
    res.end();
  });

  // 4. Start mock finding-service
  mockFindingServer = http.createServer((req, res) => {
    if (req.url === '/health/live') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ status: 'UP', service: 'finding-service' }));
    }

    if (req.url.startsWith('/api/v1/findings')) {
      const correlation = req.headers['x-correlation-id'];
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'X-Correlation-ID': correlation || 'none'
      });
      return res.end(JSON.stringify({
        success: true,
        data: [{ id: 'mock-finding-1', severity: 'HIGH', status: 'OPEN' }],
        receivedCorrelationId: correlation
      }));
    }

    if (req.url.startsWith('/api/v1/drift')) {
      const correlation = req.headers['x-correlation-id'];
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'X-Correlation-ID': correlation || 'none'
      });
      return res.end(JSON.stringify({
        success: true,
        data: { driftRatePercent: 12.5, monitoredAssets: 20 },
        receivedCorrelationId: correlation
      }));
    }

    if (req.url.startsWith('/api/v1/exceptions')) {
      const correlation = req.headers['x-correlation-id'];
      res.writeHead(201, {
        'Content-Type': 'application/json',
        'X-Correlation-ID': correlation || 'none'
      });
      return res.end(JSON.stringify({
        success: true,
        data: { id: 'mock-exception-1', status: 'PENDING' },
        receivedCorrelationId: correlation
      }));
    }

    res.writeHead(404);
    res.end();
  });

  // 5. Start mock audit-service
  mockAuditServer = http.createServer((req, res) => {
    if (req.url === '/health/live') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ status: 'UP', service: 'audit-service' }));
    }

    if (req.url.startsWith('/api/v1/audit/events')) {
      const correlation = req.headers['x-correlation-id'];
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'X-Correlation-ID': correlation || 'none'
      });
      return res.end(JSON.stringify({
        success: true,
        data: [{ id: 'mock-audit-1', sequence_number: 1, event_type: 'ASSET_CREATED' }],
        receivedCorrelationId: correlation
      }));
    }

    if (req.url.startsWith('/api/v1/audit/verify')) {
      const correlation = req.headers['x-correlation-id'];
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'X-Correlation-ID': correlation || 'none'
      });
      return res.end(JSON.stringify({
        success: true,
        data: { valid: true, totalVerified: 5 },
        receivedCorrelationId: correlation
      }));
    }

    res.writeHead(404);
    res.end();
  });

  mockAssetServer.listen(0, '127.0.0.1', () => {
    const assetPort = mockAssetServer.address().port;
    mockAssetUrl = `http://127.0.0.1:${assetPort}`;
    process.env.ASSET_SERVICE_URL = mockAssetUrl;

    mockPolicyServer.listen(0, '127.0.0.1', () => {
      const policyPort = mockPolicyServer.address().port;
      mockPolicyUrl = `http://127.0.0.1:${policyPort}`;
      process.env.POLICY_SERVICE_URL = mockPolicyUrl;

      mockAssessmentServer.listen(0, '127.0.0.1', () => {
        const assessmentPort = mockAssessmentServer.address().port;
        mockAssessmentUrl = `http://127.0.0.1:${assessmentPort}`;
        process.env.ASSESSMENT_SERVICE_URL = mockAssessmentUrl;

        mockFindingServer.listen(0, '127.0.0.1', () => {
          const findingPort = mockFindingServer.address().port;
          mockFindingUrl = `http://127.0.0.1:${findingPort}`;
          process.env.FINDING_SERVICE_URL = mockFindingUrl;

          mockAuditServer.listen(0, '127.0.0.1', () => {
            const auditPort = mockAuditServer.address().port;
            mockAuditUrl = `http://127.0.0.1:${auditPort}`;
            process.env.AUDIT_SERVICE_URL = mockAuditUrl;

            // 6. Start api-gateway
            gatewayServer = http.createServer(app);
            gatewayServer.listen(0, '127.0.0.1', () => {
              const gwPort = gatewayServer.address().port;
              gatewayUrl = `http://127.0.0.1:${gwPort}`;
              done();
            });
          });
        });
      });
    });
  });
});

after((t, done) => {
  gatewayServer.close(() => {
    mockAssetServer.close(() => {
      mockPolicyServer.close(() => {
        mockAssessmentServer.close(() => {
          mockFindingServer.close(() => {
            mockAuditServer.close(done);
          });
        });
      });
    });
  });
});

describe('API Gateway Routing & Proxy Integration Tests', () => {
  test('GET /health/live returns 200 UP for gateway', async () => {
    const res = await fetch(`${gatewayUrl}/health/live`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'UP');
    assert.equal(body.service, 'api-gateway');
  });

  test('GET /health/ready checks upstream assetService, policyService, and assessmentService dependencies and returns 200 READY', async () => {
    const res = await fetch(`${gatewayUrl}/health/ready`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'READY');
    assert.equal(body.dependencies.assetService, 'UP');
    assert.equal(body.dependencies.policyService, 'UP');
    assert.equal(body.dependencies.assessmentService, 'UP');
  });

  test('GET /api/v1/unknown returns 404 problem details', async () => {
    const res = await fetch(`${gatewayUrl}/api/v1/unknown`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.status, 404);
    assert.equal(body.title, 'Gateway Endpoint Not Found');
  });

  test('GET /api/v1/assets proxies to upstream asset-service and propagates correlation ID', async () => {
    const testCorrelation = 'corr-gateway-test-9999';
    const res = await fetch(`${gatewayUrl}/api/v1/assets`, {
      headers: { 'X-Correlation-ID': testCorrelation }
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-correlation-id'), testCorrelation);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data[0].hostname, 'linux-mock-01');
    assert.equal(body.receivedCorrelationId, testCorrelation);
  });

  test('GET /api/v1/policies proxies to upstream policy-service and propagates correlation ID', async () => {
    const testCorrelation = 'corr-gateway-policy-8888';
    const res = await fetch(`${gatewayUrl}/api/v1/policies`, {
      headers: { 'X-Correlation-ID': testCorrelation }
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-correlation-id'), testCorrelation);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data[0].name, 'CIS Linux Server Benchmark');
    assert.equal(body.receivedCorrelationId, testCorrelation);
  });

  test('GET /api/v1/compliance/matrix proxies to upstream policy-service', async () => {
    const res = await fetch(`${gatewayUrl}/api/v1/compliance/matrix`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.frameworks[0].name, 'CIS');
  });

  test('GET /api/v1/scans proxies to upstream assessment-service and propagates correlation ID', async () => {
    const testCorrelation = 'corr-gateway-scan-3333';
    const res = await fetch(`${gatewayUrl}/api/v1/scans`, {
      headers: { 'X-Correlation-ID': testCorrelation }
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-correlation-id'), testCorrelation);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data[0].id, 'mock-scan-job-1');
    assert.equal(body.data[0].status, 'QUEUED');
    assert.equal(body.receivedCorrelationId, testCorrelation);
  });

  test('GET /api/v1/findings proxies to upstream finding-service and propagates correlation ID', async () => {
    const testCorrelation = 'corr-gateway-finding-1111';
    const res = await fetch(`${gatewayUrl}/api/v1/findings`, {
      headers: { 'X-Correlation-ID': testCorrelation }
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-correlation-id'), testCorrelation);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data[0].id, 'mock-finding-1');
    assert.equal(body.data[0].severity, 'HIGH');
    assert.equal(body.receivedCorrelationId, testCorrelation);
  });

  test('GET /api/v1/drift proxies to upstream finding-service', async () => {
    const res = await fetch(`${gatewayUrl}/api/v1/drift`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.driftRatePercent, 12.5);
  });

  test('POST /api/v1/exceptions proxies to upstream finding-service', async () => {
    const res = await fetch(`${gatewayUrl}/api/v1/exceptions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ finding_id: '00000000-0000-0000-0000-000000000001' })
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.status, 'PENDING');
  });

  test('GET /api/v1/audit/events proxies to upstream audit-service and propagates correlation ID', async () => {
    const testCorrelation = 'corr-gateway-audit-5555';
    const res = await fetch(`${gatewayUrl}/api/v1/audit/events`, {
      headers: { 'X-Correlation-ID': testCorrelation }
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-correlation-id'), testCorrelation);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data[0].id, 'mock-audit-1');
    assert.equal(body.data[0].event_type, 'ASSET_CREATED');
    assert.equal(body.receivedCorrelationId, testCorrelation);
  });

  test('GET /api/v1/audit/verify proxies to upstream audit-service', async () => {
    const res = await fetch(`${gatewayUrl}/api/v1/audit/verify`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.valid, true);
    assert.equal(body.data.totalVerified, 5);
  });

  test('Upstream connection error returns 503 Bad Gateway', async () => {
    // point to an unreachable port
    process.env.ASSET_SERVICE_URL = 'http://127.0.0.1:59999';
    const res = await fetch(`${gatewayUrl}/api/v1/assets`);
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.status, 503);
    assert.equal(body.title, 'Bad Gateway');
    assert.ok(body.detail.includes('Asset Service is currently unreachable'));

    // restore
    process.env.ASSET_SERVICE_URL = mockAssetUrl;
  });
});
