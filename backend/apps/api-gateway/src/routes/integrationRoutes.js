/**
 * Domain 8 Enterprise Identity & Ecosystem Integration Router
 * Exposes REST endpoints for SSO, MFA, ServiceNow, Jira, SIEM, ChatOps, PagerDuty, Webhooks, and SCIM
 */

import { Router } from 'express';
import { successResponse, ProblemDetailsException } from '@aegis/contracts';
import { ssoService } from '../integrations/ssoService.js';
import { serviceNowService } from '../integrations/serviceNowService.js';
import { jiraService } from '../integrations/jiraService.js';
import { siemStreamerService } from '../integrations/siemStreamerService.js';
import { mfaPushService } from '../integrations/mfaPushService.js';
import { chatOpsService } from '../integrations/chatOpsService.js';
import { pagerDutyService } from '../integrations/pagerDutyService.js';
import { webhookDispatcher } from '../integrations/webhookDispatcher.js';
import { scimService } from '../integrations/scimService.js';
import { globalTracer, SpanKind, SpanStatusCode } from '@aegis/logger';

export const integrationRouter = Router();
export const scimRouter = Router();

// ==========================================
// 8.5 Enterprise SSO / OIDC Endpoints
// ==========================================
integrationRouter.get('/auth/sso/login', (req, res, next) => {
  try {
    const { idp = 'okta', redirect_uri = 'https://aegis.defense.gov/callback', state } = req.query;
    const auth = ssoService.generateAuthUrl({ idp, redirectUri: redirect_uri, state });
    res.status(200).json(successResponse(auth, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

integrationRouter.post('/auth/sso/callback', async (req, res, next) => {
  try {
    const { code, state, custom_user } = req.body || {};
    const session = await ssoService.handleCallback({ code, state, customUser: custom_user });
    res.status(200).json(successResponse(session, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 8.10 Two-Factor Out-of-Band Push (MFA)
// ==========================================
integrationRouter.post('/auth/mfa/challenge', async (req, res, next) => {
  try {
    const { requester_id, authorizer_id, reason, target_asset_id, channel } = req.body || {};
    const challenge = await mfaPushService.createPushChallenge({
      requesterId: requester_id,
      authorizerId: authorizer_id,
      reason,
      targetAssetId: target_asset_id,
      channel
    });
    res.status(201).json(successResponse(challenge, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

integrationRouter.post('/auth/mfa/respond', async (req, res, next) => {
  try {
    const { challenge_id, authorizer_id, decision, totp_code } = req.body || {};
    const challenge = await mfaPushService.respondToChallenge({
      challengeId: challenge_id,
      authorizerId: authorizer_id,
      decision,
      totpCode: totp_code
    });
    res.status(200).json(successResponse(challenge, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 8.7 ServiceNow ITSM Change Request Gate
// ==========================================
integrationRouter.post('/integrations/servicenow/validate-cr', async (req, res, next) => {
  try {
    const { cr_number, asset_id, execution_time } = req.body || {};
    const validation = await serviceNowService.validateChangeRequest({
      crNumber: cr_number,
      assetId: asset_id,
      executionTime: execution_time
    });
    res.status(200).json(successResponse(validation, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

integrationRouter.post('/integrations/servicenow/cr', async (req, res, next) => {
  try {
    const cr = await serviceNowService.registerChangeRequest(req.body || {});
    res.status(201).json(successResponse(cr, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 8.8 Jira Service Management Sync
// ==========================================
integrationRouter.post('/integrations/jira/issues/sync', async (req, res, next) => {
  try {
    const { finding_id, control_id, title, severity, asset_hostname, risk_score } = req.body || {};
    const issue = await jiraService.syncFindingIssue({
      findingId: finding_id,
      controlId: control_id,
      title,
      severity,
      assetHostname: asset_hostname,
      riskScore: risk_score
    });
    res.status(201).json(successResponse(issue, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

integrationRouter.post('/integrations/jira/issues/resolve', async (req, res, next) => {
  try {
    const { finding_id, remediation_plan_id, resolution } = req.body || {};
    const issue = await jiraService.resolveFindingIssue({
      findingId: finding_id,
      remediationPlanId: remediation_plan_id,
      resolution
    });
    res.status(200).json(successResponse(issue, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

integrationRouter.get('/integrations/jira/issues', (req, res, next) => {
  try {
    const { status } = req.query;
    const issues = jiraService.listIssues({ status });
    res.status(200).json(successResponse(issues, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 8.9 SIEM / SOAR Log Forwarding (CEF / Syslog)
// ==========================================
integrationRouter.post('/integrations/siem/stream', async (req, res, next) => {
  try {
    const { event_type, severity, asset_id, actor_id, details, destinations } = req.body || {};
    const result = await siemStreamerService.streamSecurityEvent({
      eventType: event_type,
      severity,
      assetId: asset_id,
      actorId: actor_id,
      details,
      destinations
    });
    res.status(201).json(successResponse(result, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

integrationRouter.get('/integrations/siem/stats', (req, res, next) => {
  try {
    const stats = siemStreamerService.getStats();
    res.status(200).json(successResponse(stats, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 8.11 ChatOps Alerting (Slack / MS Teams)
// ==========================================
integrationRouter.post('/integrations/chatops/alert', async (req, res, next) => {
  try {
    const { platform, channel, title, severity, control_id, asset_hostname, details, action_url } = req.body || {};
    const alert = await chatOpsService.sendAlert({
      platform,
      channel,
      title,
      severity,
      controlId: control_id,
      assetHostname: asset_hostname,
      details,
      actionUrl: action_url
    });
    res.status(201).json(successResponse(alert, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

integrationRouter.get('/integrations/chatops/recent', (req, res, next) => {
  try {
    const alerts = chatOpsService.getRecentAlerts();
    res.status(200).json(successResponse(alerts, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 8.12 PagerDuty Incident Escalation
// ==========================================
integrationRouter.post('/integrations/pagerduty/trigger', async (req, res, next) => {
  try {
    const { summary, severity, source, dedup_key, custom_details } = req.body || {};
    const result = await pagerDutyService.triggerIncident({
      summary,
      severity,
      source,
      dedupKey: dedup_key,
      customDetails: custom_details
    });
    res.status(201).json(successResponse(result, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

integrationRouter.post('/integrations/pagerduty/resolve', async (req, res, next) => {
  try {
    const { dedup_key, resolution_note } = req.body || {};
    const result = await pagerDutyService.resolveIncident({
      dedupKey: dedup_key,
      resolutionNote: resolution_note
    });
    res.status(200).json(successResponse(result, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 8.13 Customer Webhook Subscriptions
// ==========================================
integrationRouter.post('/integrations/webhooks', async (req, res, next) => {
  try {
    const { url, events, description, secret } = req.body || {};
    const sub = await webhookDispatcher.registerSubscription({ url, events, description, secret });
    res.status(201).json(successResponse(sub, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

integrationRouter.get('/integrations/webhooks', (req, res, next) => {
  try {
    const subs = webhookDispatcher.listSubscriptions();
    res.status(200).json(successResponse(subs, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

integrationRouter.post('/integrations/webhooks/dispatch', async (req, res, next) => {
  try {
    const { event_type, payload } = req.body || {};
    const deliveries = await webhookDispatcher.dispatchEvent({ eventType: event_type, payload });
    res.status(200).json(successResponse(deliveries, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// ==========================================
// Domain 9.18 OpenTelemetry Distributed Tracing
// ==========================================

integrationRouter.get('/telemetry/traces', (req, res, next) => {
  try {
    const { limit = 20 } = req.query;
    const traces = globalTracer.listRecentTraces(parseInt(limit, 10));
    res.status(200).json(successResponse(traces, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

integrationRouter.get('/telemetry/traces/:traceId', (req, res, next) => {
  try {
    const tree = globalTracer.getTraceTree(req.params.traceId);
    if (!tree) {
      throw new ProblemDetailsException({
        status: 404,
        title: 'Trace Not Found',
        detail: `No distributed trace found for traceId '${req.params.traceId}'.`,
        type: 'https://aegis.defense.gov/errors/trace-not-found'
      });
    }
    res.status(200).json(successResponse({
      ...tree,
      jaegerSpans: tree.spans.map(s => s.toJaegerSpan()),
      zipkinSpans: tree.spans.map(s => s.toZipkinSpan())
    }, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

integrationRouter.post('/telemetry/spans', (req, res, next) => {
  try {
    const { name, trace_id, parent_span_id, kind, attributes, duration_ms } = req.body || {};
    const span = globalTracer.startSpan(name || 'Anonymous Span', {
      traceparent: trace_id ? `00-${trace_id}-${parent_span_id || '0000000000000000'}-01` : null,
      kind: kind || SpanKind.INTERNAL,
      attributes
    });
    if (duration_ms) {
      span.durationMs = duration_ms;
      span.endTime = span.startTime + duration_ms;
    }
    span.setStatus(SpanStatusCode.OK);
    globalTracer.recordSpan(span);

    res.status(201).json(successResponse({
      traceId: span.traceId,
      spanId: span.spanId,
      traceparent: span.toTraceparent()
    }, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 8.14 SCIM 2.0 Directory Synchronization
// ==========================================
scimRouter.get('/Users', (req, res, next) => {
  try {
    const { startIndex, count, filter } = req.query;
    const response = scimService.listUsers({
      startIndex: startIndex ? parseInt(startIndex, 10) : 1,
      count: count ? parseInt(count, 10) : 50,
      filter
    });
    res.status(200).json(response);
  } catch (err) {
    next(err);
  }
});

scimRouter.post('/Users', (req, res, next) => {
  try {
    const user = scimService.createUser(req.body || {});
    res.status(201).json(user);
  } catch (err) {
    next(err);
  }
});

scimRouter.get('/Users/:id', (req, res, next) => {
  try {
    const user = scimService.getUser(req.params.id);
    if (!user) {
      return res.status(404).json({
        schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
        status: '404',
        detail: `User ${req.params.id} not found`
      });
    }
    res.status(200).json(user);
  } catch (err) {
    next(err);
  }
});

scimRouter.patch('/Users/:id', (req, res, next) => {
  try {
    const updated = scimService.updateUser(req.params.id, req.body || {});
    if (!updated) {
      return res.status(404).json({
        schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
        status: '404',
        detail: `User ${req.params.id} not found`
      });
    }
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
});

scimRouter.delete('/Users/:id', (req, res, next) => {
  try {
    const deleted = scimService.deleteUser(req.params.id);
    res.status(deleted ? 204 : 404).send();
  } catch (err) {
    next(err);
  }
});

scimRouter.get('/Groups', (req, res, next) => {
  try {
    const groups = scimService.listGroups();
    res.status(200).json(groups);
  } catch (err) {
    next(err);
  }
});
