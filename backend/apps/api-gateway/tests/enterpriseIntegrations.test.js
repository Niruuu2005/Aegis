import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../src/app.js';
import { enforceRbacAbac } from '../src/integrations/rbacAbacMiddleware.js';

let server;
let baseUrl;

before(async () => {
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
  await new Promise((resolve) => server.close(resolve));
});

describe('Domain 8: Enterprise Identity & Ecosystem Integrations Test Suite', () => {
  // 8.5 Enterprise SSO / OIDC
  describe('8.5 Enterprise Single Sign-On (SSO / OIDC)', () => {
    let authCode;

    test('GET /api/v1/auth/sso/login generates IdP authorization URL and state token', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/sso/login?idp=okta&redirect_uri=https://aegis.defense.gov/callback`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.data.authUrl.includes('defense.okta.com'));
      assert.ok(body.data.state);
      assert.ok(body.data.authCode);
      authCode = body.data.authCode;
    });

    test('POST /api/v1/auth/sso/callback exchanges code for verified bearer session', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/sso/callback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: authCode })
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.data.sessionToken.startsWith('aegis-sso-'));
      assert.equal(body.data.tokenType, 'Bearer');
      assert.equal(body.data.user.idp, 'okta');
      assert.ok(body.data.claims.roles.includes('SecOps-Admin'));
    });
  });

  // 8.6 Fine-Grained RBAC & ABAC Middleware
  describe('8.6 Fine-Grained RBAC & ABAC Policy Enforcement', () => {
    test('Grants access when user satisfies RBAC role hierarchy', () => {
      const middleware = enforceRbacAbac({ requiredRole: 'Compliance-Auditor' });
      const req = { user: { username: 'alice', roles: ['SecOps-Admin'] } };
      let calledNext = false;
      middleware(req, {}, (err) => {
        assert.ifError(err);
        calledNext = true;
      });
      assert.equal(calledNext, true);
    });

    test('Denies access when user lacks required RBAC role', () => {
      const middleware = enforceRbacAbac({ requiredRole: 'SecOps-Admin' });
      const req = { user: { username: 'bob', roles: ['Read-Only-Viewer'] } };
      middleware(req, {}, (err) => {
        assert.ok(err);
        assert.equal(err.status, 403);
        assert.ok(err.detail.includes('requires role'));
      });
    });

    test('Enforces ABAC network zone perimeter restriction', () => {
      const middleware = enforceRbacAbac({ targetZone: 'prod-internal' });
      const req = { user: { username: 'charlie', roles: ['Fleet-Operator'], attributes: { allowedNetworkZones: ['dmz', 'lab'] } } };
      middleware(req, {}, (err) => {
        assert.ok(err);
        assert.equal(err.status, 403);
        assert.ok(err.detail.includes('not cleared for network zone'));
      });
    });

    test('Enforces Tier 0 Asset Criticality gate requiring JIT elevation or SecOps-Admin', () => {
      const middleware = enforceRbacAbac({ targetCriticality: 'tier_0' });
      const unprivilegedReq = { user: { username: 'dave', roles: ['Fleet-Operator'], isJitElevated: false } };
      middleware(unprivilegedReq, {}, (err) => {
        assert.ok(err);
        assert.equal(err.status, 403);
        assert.ok(err.detail.includes('Tier 0'));
      });

      const elevatedReq = { user: { username: 'dave', roles: ['Fleet-Operator'], isJitElevated: true } };
      let elevatedNext = false;
      middleware(elevatedReq, {}, (err) => {
        assert.ifError(err);
        elevatedNext = true;
      });
      assert.equal(elevatedNext, true);
    });
  });

  // 8.7 ServiceNow ITSM Change Request Gate
  describe('8.7 ServiceNow ITSM Change Request (CR) Integration', () => {
    test('Validates approved ServiceNow Change Request during active window (200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/integrations/servicenow/validate-cr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cr_number: 'CHG-0001001',
          asset_id: 'd651ef50-a300-4ee5-8717-8ba06737355e'
        })
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.data.valid, true);
      assert.equal(body.data.crNumber, 'CHG-0001001');
      assert.equal(body.data.state, 'APPROVED');
    });

    test('Rejects expired ServiceNow Change Request window with 423 Locked', async () => {
      const res = await fetch(`${baseUrl}/api/v1/integrations/servicenow/validate-cr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cr_number: 'CHG-0001002' })
      });
      assert.equal(res.status, 423);
      const body = await res.json();
      assert.ok(body.title.includes('Outside ServiceNow Change Window') || body.detail.includes('outside window'));
    });
  });

  // 8.8 Jira Service Management Ticket Integration
  describe('8.8 Jira Service Management Integration', () => {
    let syncedKey;
    const testFindingId = 'fnd-' + Date.now();

    test('POST /api/v1/integrations/jira/issues/sync creates Jira issue with SLA deadline (201)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/integrations/jira/issues/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          finding_id: testFindingId,
          control_id: 'CIS-LNX-SSH-01',
          title: 'SSH PermitRootLogin Enabled',
          severity: 'HIGH',
          asset_hostname: 'aegis-lab-linux'
        })
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.ok(body.data.key.startsWith('SEC-'));
      assert.equal(body.data.priority, 'High');
      assert.equal(body.data.status, 'OPEN');
      assert.ok(body.data.slaDeadline);
      syncedKey = body.data.key;
    });

    test('POST /api/v1/integrations/jira/issues/resolve auto-closes ticket upon verified remediation (200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/integrations/jira/issues/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          finding_id: testFindingId,
          remediation_plan_id: 'plan-12345'
        })
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.data.key, syncedKey);
      assert.equal(body.data.status, 'DONE');
      assert.ok(body.data.resolvedAt);
    });
  });

  // 8.9 SIEM / SOAR Log Forwarding (CEF / Syslog)
  describe('8.9 SIEM / SOAR Log Forwarding Engine', () => {
    test('POST /api/v1/integrations/siem/stream generates CEF and Syslog RFC 5424 formats (201)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/integrations/siem/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_type: 'SCM_SECURITY_DRIFT_DETECTED',
          severity: 'CRITICAL',
          asset_id: 'd651ef50-a300-4ee5-8717-8ba06737355e',
          actor_id: 'automated-scanner',
          details: { controlId: 'CIS-LNX-PW-01', message: 'Weak password policy detected' }
        })
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.ok(body.data.cef.startsWith('CEF:0|AEGIS|SCM|1.0|'));
      assert.ok(body.data.syslog.includes('aegis-gateway'));
      assert.ok(body.data.syslog.includes('[aegis@32473'));
    });

    test('GET /api/v1/integrations/siem/stats returns forwarding metrics (200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/integrations/siem/stats`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.data.totalForwarded >= 1);
    });
  });

  // 8.10 Two-Factor Out-of-Band Push Approval (Dual Authorization)
  describe('8.10 Two-Factor Out-of-Band Push Approval Gate', () => {
    let challengeId;

    test('POST /api/v1/auth/mfa/challenge dispatches push notification to secondary officer (201)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/mfa/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requester_id: 'Operator-Bob',
          authorizer_id: 'SecOps-Alice',
          reason: 'Tier 0 Production Kernel Hardening'
        })
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.ok(body.data.challengeId.startsWith('mfa-chg-'));
      assert.equal(body.data.status, 'PENDING');
      challengeId = body.data.challengeId;
    });

    test('POST /api/v1/auth/mfa/respond approves challenge with digital signature (200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/auth/mfa/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challenge_id: challengeId,
          authorizer_id: 'SecOps-Alice',
          decision: 'APPROVED',
          totp_code: '123456'
        })
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.data.status, 'APPROVED');
      assert.ok(body.data.authorizerSignature);
    });
  });

  // 8.11 ChatOps Alerting (Slack / Teams)
  describe('8.11 ChatOps Alerting Engine', () => {
    test('POST /api/v1/integrations/chatops/alert dispatches rich Slack blocks payload (201)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/integrations/chatops/alert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: 'slack',
          channel: '#secops-war-room',
          title: 'Critical Drift on Tier 0 Controller',
          severity: 'CRITICAL',
          control_id: 'CIS-WIN-SEC-01',
          asset_hostname: 'dc-01.aegis.local'
        })
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.equal(body.data.platform, 'slack');
      assert.ok(body.data.payload.attachments[0].blocks.length > 0);
    });
  });

  // 8.12 PagerDuty Incident Escalation
  describe('8.12 PagerDuty Incident Escalation', () => {
    let incidentDedupKey;

    test('POST /api/v1/integrations/pagerduty/trigger triggers PagerDuty event v2 (201)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/integrations/pagerduty/trigger`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary: 'Critical unauthorized root elevation on Tier 0 node',
          severity: 'critical',
          source: 'aegis-zero-trust-gate'
        })
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.equal(body.data.status, 'success');
      assert.ok(body.data.dedupKey);
      incidentDedupKey = body.data.dedupKey;
    });

    test('POST /api/v1/integrations/pagerduty/resolve resolves triggered incident (200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/integrations/pagerduty/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dedup_key: incidentDedupKey,
          resolution_note: 'Elevation completed and session closed'
        })
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.data.incident.status, 'RESOLVED');
    });
  });

  // 8.13 Customer Webhook Subscriptions Management
  describe('8.13 Webhook Subscriptions Management', () => {
    let subId;

    test('POST /api/v1/integrations/webhooks registers subscription (201)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/integrations/webhooks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: 'https://security.defense.gov/webhook',
          events: ['SCM_SECURITY_DRIFT_DETECTED', 'SCM_REMEDIATION_EXECUTED'],
          description: 'SOC Compliance Webhook'
        })
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.ok(body.data.id.startsWith('wh-sub-'));
      assert.ok(body.data.signingSecret);
      subId = body.data.id;
    });

    test('POST /api/v1/integrations/webhooks/dispatch signs payload with HMAC-SHA256 (200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/integrations/webhooks/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_type: 'SCM_SECURITY_DRIFT_DETECTED',
          payload: { assetId: 'd651ef50-a300-4ee5-8717-8ba06737355e', controlId: 'CIS-01' }
        })
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.data));
      assert.ok(body.data.length >= 1);
      assert.ok(body.data[0].signatureHeader.startsWith('sha256='));
    });
  });

  // 8.14 SCIM 2.0 Directory Synchronization
  describe('8.14 SCIM 2.0 Directory Synchronization (RFC 7643 / RFC 7644)', () => {
    let createdUserId;

    test('GET /scim/v2/Users returns RFC 7644 ListResponse (200)', async () => {
      const res = await fetch(`${baseUrl}/scim/v2/Users`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.schemas.includes('urn:ietf:params:scim:api:messages:2.0:ListResponse'));
      assert.ok(body.totalResults >= 1);
    });

    test('POST /scim/v2/Users provisions new corporate user (201)', async () => {
      const res = await fetch(`${baseUrl}/scim/v2/Users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName: 'john.reese@defense.gov',
          name: { formatted: 'John Reese', givenName: 'John', familyName: 'Reese' },
          roles: ['Compliance-Auditor']
        })
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.ok(body.id);
      assert.equal(body.userName, 'john.reese@defense.gov');
      assert.equal(body.active, true);
      createdUserId = body.id;
    });

    test('PATCH /scim/v2/Users/:id deactivates user upon employee exit (200)', async () => {
      const res = await fetch(`${baseUrl}/scim/v2/Users/${createdUserId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: false })
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.active, false);
    });

    test('DELETE /scim/v2/Users/:id deletes provisioned user (204)', async () => {
      const res = await fetch(`${baseUrl}/scim/v2/Users/${createdUserId}`, {
        method: 'DELETE'
      });
      assert.equal(res.status, 204);
    });
  });

  // 9.18 OpenTelemetry Distributed Tracing
  describe('9.18 OpenTelemetry Distributed Tracing (OTLP, W3C, Jaeger & Zipkin)', () => {
    let recordedTraceId;

    test('POST /api/v1/telemetry/spans records span and returns W3C traceparent (201)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/telemetry/spans`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Distributed Policy Sweep',
          attributes: { 'fleet.zone': 'dmz', 'policy.id': 'CIS-LNX-01' },
          duration_ms: 42
        })
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      assert.ok(body.data.traceId);
      assert.ok(body.data.spanId);
      assert.match(body.data.traceparent, /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
      recordedTraceId = body.data.traceId;
    });

    test('GET /api/v1/telemetry/traces lists active distributed traces (200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/telemetry/traces?limit=10`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.data));
      assert.ok(body.data.some(t => t.traceId === recordedTraceId));
    });

    test('GET /api/v1/telemetry/traces/:traceId returns DAG tree with Jaeger and Zipkin formats (200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/telemetry/traces/${recordedTraceId}`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.data.traceId, recordedTraceId);
      assert.ok(body.data.tree);
      assert.ok(Array.isArray(body.data.jaegerSpans));
      assert.ok(Array.isArray(body.data.zipkinSpans));
      assert.equal(body.data.jaegerSpans[0].traceID, recordedTraceId);
    });
  });
});
