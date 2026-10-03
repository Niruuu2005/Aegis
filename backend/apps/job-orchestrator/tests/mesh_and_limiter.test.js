import { describe, test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { ZoneRouter } from '../src/mesh/zoneRouter.js';
import { BandwidthLimiter } from '../src/limiter/bandwidthLimiter.js';
import { OrchestratorService } from '../src/services/orchestratorService.js';
import { app } from '../src/app.js';

describe('Domain 4.15 & 4.16: Distributed Collector Mesh & Bandwidth Throttling', () => {
  describe('Domain 4.15: Distributed Collector Mesh Clustering (ZoneRouter)', () => {
    let router;

    beforeEach(() => {
      router = new ZoneRouter({ heartbeatTimeoutMs: 1000 });
      router.registerCollector({
        collectorId: 'collector-dmz-01',
        zone: 'us-east-dmz',
        capabilities: ['ssh'],
        maxConcurrency: 5
      });
      router.registerCollector({
        collectorId: 'collector-pci-01',
        zone: 'eu-west-pci',
        capabilities: ['ssh', 'winrm'],
        maxConcurrency: 10
      });
      router.registerCollector({
        collectorId: 'collector-default-01',
        zone: 'default',
        capabilities: ['ssh', 'winrm'],
        maxConcurrency: 20
      });
    });

    test('routes job directly to matching zone collector', () => {
      const decision = router.routeJob({ targetZone: 'us-east-dmz', requiredProtocol: 'ssh' });
      assert.equal(decision.routed, true);
      assert.equal(decision.collectorId, 'collector-dmz-01');
      assert.equal(decision.zone, 'us-east-dmz');
      assert.equal(decision.isDirectMatch, true);
    });

    test('routes job requiring winrm to collector supporting winrm', () => {
      // us-east-dmz only supports ssh; winrm should fall back or route to eu-west-pci / default
      const decision = router.routeJob({ targetZone: 'eu-west-pci', requiredProtocol: 'winrm' });
      assert.equal(decision.routed, true);
      assert.equal(decision.collectorId, 'collector-pci-01');
      assert.equal(decision.zone, 'eu-west-pci');
      assert.equal(decision.isDirectMatch, true);
    });

    test('falls back to default zone when target zone has no active collector', () => {
      const decision = router.routeJob({ targetZone: 'asia-tokyo-vpc', requiredProtocol: 'ssh', allowCrossZone: true });
      assert.equal(decision.routed, true);
      assert.equal(decision.collectorId, 'collector-default-01');
      assert.equal(decision.zone, 'default');
      assert.equal(decision.isDirectMatch, false);
    });

    test('load balances across collectors in same zone by least load ratio', () => {
      router.registerCollector({
        collectorId: 'collector-dmz-02',
        zone: 'us-east-dmz',
        capabilities: ['ssh'],
        maxConcurrency: 5
      });

      // Give collector-dmz-01 2 jobs
      router.incrementJob('collector-dmz-01');
      router.incrementJob('collector-dmz-01');

      // Next job should route to collector-dmz-02
      const decision = router.routeJob({ targetZone: 'us-east-dmz', requiredProtocol: 'ssh' });
      assert.equal(decision.routed, true);
      assert.equal(decision.collectorId, 'collector-dmz-02');
    });

    test('getMeshTopology returns structured zone and capacity summary', () => {
      const topology = router.getMeshTopology();
      assert.equal(topology.totalZones, 3);
      assert.equal(topology.totalCollectors, 3);
      assert.equal(topology.healthyCollectors, 3);
      assert.equal(topology.clusterCapacity, 35); // 5 + 10 + 20
    });
  });

  describe('Domain 4.16: Adaptive Bandwidth Throttling (BandwidthLimiter)', () => {
    let limiter;

    beforeEach(() => {
      limiter = new BandwidthLimiter({ maxConcurrentPerSubnet: 2, maxConcurrentGlobal: 5 });
    });

    test('normalizes IPv4 addresses into standard /24 subnets', () => {
      assert.equal(limiter.getSubnetKey('192.168.1.50'), '192.168.1.0/24');
      assert.equal(limiter.getSubnetKey('10.200.5.254'), '10.200.5.0/24');
      assert.equal(limiter.getSubnetKey('172.16.0.1', 16), '172.16.0.0/16');
    });

    test('enforces subnet concurrency limit and throttles excess requests', () => {
      const targetIp = '10.50.1.100';

      // 1st job on subnet
      const res1 = limiter.acquireToken(targetIp, 'job-001');
      assert.equal(res1.acquired, true);
      assert.equal(res1.activeSubnetJobs, 1);

      // 2nd job on subnet (different IP, same /24)
      const res2 = limiter.acquireToken('10.50.1.101', 'job-002');
      assert.equal(res2.acquired, true);
      assert.equal(res2.activeSubnetJobs, 2);

      // 3rd job on same subnet should be throttled
      const res3 = limiter.acquireToken('10.50.1.102', 'job-003');
      assert.equal(res3.acquired, false);
      assert.equal(res3.reason, 'SUBNET_CONCURRENCY_LIMIT_EXCEEDED');
      assert.ok(res3.retryAfterMs > 0);

      // Release 1st job
      const rel1 = limiter.releaseToken('job-001');
      assert.equal(rel1.released, true);

      // Now 3rd job can acquire token
      const res3Retry = limiter.acquireToken('10.50.1.102', 'job-003');
      assert.equal(res3Retry.acquired, true);
    });

    test('getSubnetMetrics reports accurate utilization statistics', () => {
      limiter.acquireToken('192.168.1.10', 'job-a');
      limiter.acquireToken('192.168.1.20', 'job-b');
      limiter.acquireToken('10.0.0.5', 'job-c');

      const metrics = limiter.getSubnetMetrics();
      assert.equal(metrics.totalMonitoredSubnets, 2);
      assert.equal(metrics.globalActiveJobs, 3);
      assert.equal(metrics.maxPerSubnet, 2);

      const subnet192 = metrics.subnets.find(s => s.subnet === '192.168.1.0/24');
      assert.ok(subnet192);
      assert.equal(subnet192.activeJobs, 2);
      assert.equal(subnet192.utilizationPct, 100);
    });
  });

  describe('Integrated OrchestratorService & HTTP Mesh Endpoints', () => {
    let server;
    let baseUrl;

    beforeEach(async () => {
      await new Promise((resolve) => {
        server = http.createServer(app);
        server.listen(0, '127.0.0.1', () => {
          const port = server.address().port;
          baseUrl = `http://127.0.0.1:${port}`;
          resolve();
        });
      });
    });

    afterEach(async () => {
      await new Promise(resolve => server.close(resolve));
    });

    test('OrchestratorService handleJob integrates zone routing and bandwidth limiting', async () => {
      const mockBroker = { channel: { consume: () => {} } };
      const testLimiter = new BandwidthLimiter({ maxConcurrentPerSubnet: 1 });
      const testRouter = new ZoneRouter();
      testRouter.registerCollector({
        collectorId: 'collector-test-edge',
        zone: 'edge-dmz',
        capabilities: ['ssh'],
        maxConcurrency: 5
      });

      const orchestrator = new OrchestratorService(mockBroker, {
        bandwidthLimiter: testLimiter,
        zoneRouter: testRouter
      });

      const jobPayload = {
        jobId: '00000000-0000-0000-0000-000000000001',
        assetId: '11111111-1111-1111-1111-111111111111',
        policyId: '22222222-2222-2222-2222-222222222222',
        ipAddress: '10.20.30.40',
        networkZone: 'edge-dmz',
        protocol: 'ssh'
      };

      const lease = await orchestrator.handleJob(jobPayload);
      assert.equal(lease.jobId, jobPayload.jobId);
      assert.equal(lease.collectorId, 'collector-test-edge');
      assert.equal(lease.zone, 'edge-dmz');
      assert.equal(lease.subnet, '10.20.30.0/24');

      // Second simultaneous job on same subnet should throw throttle error
      const secondPayload = {
        ...jobPayload,
        jobId: '00000000-0000-0000-0000-000000000002',
        ipAddress: '10.20.30.41'
      };

      await assert.rejects(async () => {
        await orchestrator.handleJob(secondPayload);
      }, /THROTTLED/);

      // Releasing lease clears throttle
      orchestrator.releaseLease(jobPayload.jobId);
      const secondLease = await orchestrator.handleJob(secondPayload);
      assert.equal(secondLease.jobId, secondPayload.jobId);

      orchestrator.releaseLease(secondPayload.jobId);
    });

    test('GET /api/v1/mesh/status returns topology and throttling metrics', async () => {
      const res = await fetch(`${baseUrl}/api/v1/mesh/status`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.data?.topology);
      assert.ok(body.data?.throttling);
      assert.ok(typeof body.data.topology.totalCollectors === 'number');
    });

    test('POST /api/v1/mesh/collectors/register registers worker node', async () => {
      const res = await fetch(`${baseUrl}/api/v1/mesh/collectors/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collectorId: 'collector-dynamic-node-99',
          zone: 'cloud-aws',
          capabilities: ['ssh'],
          hostname: 'aws-collector.internal',
          maxConcurrency: 15
        })
      });

      assert.equal(res.status, 201);
      const body = await res.json();
      assert.equal(body.data?.collectorId, 'collector-dynamic-node-99');
      assert.equal(body.data?.zone, 'cloud-aws');

      // Heartbeat test
      const hbRes = await fetch(`${baseUrl}/api/v1/mesh/collectors/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collectorId: 'collector-dynamic-node-99' })
      });
      assert.equal(hbRes.status, 200);
      const hbBody = await hbRes.json();
      assert.equal(hbBody.data?.heartbeatRecorded, true);
    });
  });
});
