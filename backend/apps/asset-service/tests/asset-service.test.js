import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../src/app.js';
import { close as closeDb, query } from '../src/db/index.js';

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

after(async () => {
  await new Promise(res => server.close(res));
  // Clean up any test records created
  try {
    await query("DELETE FROM assets WHERE hostname LIKE 'test-%' OR hostname LIKE 'aws-%' OR hostname LIKE 'k8s-%' OR hostname LIKE 'sn-%' OR hostname LIKE 'cisco-%'");
    await query("DELETE FROM cmdb_sync_logs WHERE external_system IN ('servicenow', 'jira')");
  } catch {}
  await closeDb();
});

describe('Asset Service HTTP & Contract Unit Tests (Domain 1: Fleet Discovery & Scope)', () => {
  test('GET /health/live returns 200 OK with process uptime', async () => {
    const res = await fetch(`${baseUrl}/health/live`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'UP');
    assert.equal(body.service, 'asset-service');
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
    const res = await fetch(`${baseUrl}/api/v1/invalid-route`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.status, 404);
    assert.equal(body.title, 'Resource Not Found');
    assert.ok(body.detail.includes('/api/v1/invalid-route'));
  });

  test('POST /api/v1/assets rejects missing hostname with 400 problem details', async () => {
    const res = await fetch(`${baseUrl}/api/v1/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ipAddress: '10.0.0.1',
        osType: 'linux',
        credentialRef: 'vault://linux/prod'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.ok(body.detail.includes('Hostname is required'));
  });

  test('POST /api/v1/assets rejects plaintext secrets with 400 security violation', async () => {
    const res = await fetch(`${baseUrl}/api/v1/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hostname: 'test-host-01',
        ipAddress: '10.0.0.1',
        osType: 'linux',
        credentialRef: 'my-plaintext-password-123'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.equal(body.title, 'Invalid Credential Reference');
    assert.ok(body.detail.includes('vault://'));
  });

  test('POST /api/v1/assets rejects invalid osType with 400 validation error', async () => {
    const res = await fetch(`${baseUrl}/api/v1/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hostname: 'test-host-02',
        ipAddress: '10.0.0.1',
        osType: 'unsupported-os',
        credentialRef: 'vault://linux/prod'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.status, 400);
    assert.ok(body.detail.includes('osType must be one of'));
  });

  test('1.10: Registers Windows Server asset with Active Directory metadata', async () => {
    const res = await fetch(`${baseUrl}/api/v1/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hostname: 'test-win-dc01',
        ipAddress: '10.10.2.5',
        osType: 'windows',
        environment: 'prod',
        criticality: 'tier_0',
        networkZone: 'identity-zone',
        credentialRef: 'vault://windows/prod/ad-admin',
        adDomain: 'CORP.AEGIS.INTERNAL',
        adOu: 'OU=DomainControllers,DC=corp,DC=aegis,DC=internal',
        osVersion: '10.0.20348',
        osEdition: 'Windows Server 2022 Datacenter',
        tags: ['domain-controller', 'ad', 'tier-0']
      })
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.hostname, 'test-win-dc01');
    assert.equal(body.data.os_type, 'windows');
    assert.equal(body.data.asset_type, 'windows_server');
    assert.equal(body.data.platform_metadata.adDomain, 'CORP.AEGIS.INTERNAL');
    assert.equal(body.data.platform_metadata.osEdition, 'Windows Server 2022 Datacenter');
  });

  test('1.11: Executes Cloud CSPM Discovery for AWS and registers cloud VMs', async () => {
    const res = await fetch(`${baseUrl}/api/v1/assets/discovery/cloud`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'aws', region: 'us-east-1' })
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.provider, 'aws');
    assert.ok(body.data.discoveredCount >= 2);
    assert.ok(body.data.assets.some(a => a.hostname.includes('aws-ec2-prod-web01')));
  });

  test('1.12: Executes Kubernetes Node & Cluster Discovery', async () => {
    const res = await fetch(`${baseUrl}/api/v1/assets/discovery/k8s`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clusterName: 'test-k8s-cluster' })
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.clusterName, 'test-k8s-cluster');
    assert.ok(body.data.discoveredCount >= 3);
    assert.ok(body.data.nodes.some(n => n.hostname.includes('k8s-cp-prod-01')));
  });

  test('1.13: Registers Network & Security Appliance profile (Cisco / Palo Alto)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/assets/discovery/appliance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hostname: 'cisco-core-sw01',
        managementIp: '10.254.0.1',
        applianceType: 'cisco_ios',
        deviceRole: 'CORE_SWITCH',
        firmwareVersion: 'IOS-XE 17.9.4a',
        serialNumber: 'SN-CAT9K-98124',
        criticality: 'tier_0'
      })
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.hostname, 'cisco-core-sw01');
    assert.equal(body.data.os_type, 'network');
    assert.equal(body.data.asset_type, 'network_appliance');
    assert.equal(body.data.platform_metadata.firmwareVersion, 'IOS-XE 17.9.4a');
  });

  test('1.14: Reconciles Ephemeral Target Lifecycle & Auto-Prunes Stale Nodes', async () => {
    // 1. Create an ephemeral asset
    await fetch(`${baseUrl}/api/v1/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hostname: 'test-spot-vm-99',
        ipAddress: '10.99.1.5',
        osType: 'linux',
        lifecycleState: 'EPHEMERAL',
        credentialRef: 'vault://linux/prod/spot-99',
        tags: ['ephemeral', 'auto-scaling']
      })
    });

    // 2. Run reconciliation with dryRun: true
    const resDry = await fetch(`${baseUrl}/api/v1/assets/reconcile/lifecycle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maxAgeHours: 0, dryRun: true })
    });
    assert.equal(resDry.status, 200);
    const bodyDry = await resDry.json();
    assert.equal(bodyDry.data.dryRun, true);
    assert.ok(bodyDry.data.reconciledCount >= 1);

    // 3. Run reconciliation with dryRun: false
    const resPrune = await fetch(`${baseUrl}/api/v1/assets/reconcile/lifecycle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maxAgeHours: 0, dryRun: false })
    });
    assert.equal(resPrune.status, 200);
    const bodyPrune = await resPrune.json();
    assert.equal(bodyPrune.data.dryRun, false);
    assert.ok(bodyPrune.data.reconciledCount >= 1);
  });

  test('1.15: Synchronizes bi-directionally with CMDB (ServiceNow) and attests SHA-256 checksum', async () => {
    // 1. Trigger CMDB import
    const res = await fetch(`${baseUrl}/api/v1/assets/sync/cmdb`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system: 'servicenow', direction: 'import' })
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.system, 'servicenow');
    assert.ok(body.data.syncedCount >= 2);
    assert.ok(typeof body.data.checksum === 'string');
    assert.equal(body.data.checksum.length, 64); // SHA-256 length

    // 2. Query CMDB sync history
    const histRes = await fetch(`${baseUrl}/api/v1/assets/sync/cmdb/history?limit=5`);
    assert.equal(histRes.status, 200);
    const histBody = await histRes.json();
    assert.equal(histBody.success, true);
    assert.ok(Array.isArray(histBody.data));
    assert.ok(histBody.data.length >= 1);
    assert.equal(histBody.data[0].external_system, 'servicenow');
  });

  test('Requests propagate and return X-Correlation-ID header', async () => {
    const customCorrelation = 'corr-test-custom-12345';
    const res = await fetch(`${baseUrl}/health/live`, {
      headers: { 'X-Correlation-ID': customCorrelation }
    });
    assert.equal(res.headers.get('x-correlation-id'), customCorrelation);
  });
});
