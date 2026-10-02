import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { OpenTelemetryTracer, Span, SpanKind, SpanStatusCode } from '../src/index.js';

describe('Domain 9.18: OpenTelemetry Distributed Tracing Engine', () => {
  test('Creates span with valid traceId and spanId', () => {
    const tracer = new OpenTelemetryTracer('test-service');
    const span = tracer.startSpan('HTTP GET /api/v1/assets', {
      kind: SpanKind.SERVER,
      attributes: { 'http.method': 'GET', 'http.target': '/api/v1/assets' }
    });

    assert.equal(span.name, 'HTTP GET /api/v1/assets');
    assert.equal(span.kind, SpanKind.SERVER);
    assert.match(span.traceId, /^[0-9a-f]{32}$/);
    assert.match(span.spanId, /^[0-9a-f]{16}$/);
    assert.equal(span.attributes['service.name'], 'test-service');
  });

  test('Propagates W3C traceparent header between spans', () => {
    const tracer = new OpenTelemetryTracer('gateway-service');
    const rootSpan = tracer.startSpan('Incoming API Request');
    const traceparent = rootSpan.toTraceparent();

    assert.match(traceparent, /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);

    const childSpan = tracer.startSpan('Database Query', { traceparent });
    assert.equal(childSpan.traceId, rootSpan.traceId);
    assert.equal(childSpan.parentSpanId, rootSpan.spanId);
  });

  test('Exports spans to Jaeger and Zipkin v2 models', () => {
    const tracer = new OpenTelemetryTracer('collector-service');
    const span = tracer.startSpan('Scan Target Host', {
      attributes: { 'asset.ip': '10.0.0.5' }
    });
    span.addEvent('SSH_HANDSHAKE_COMPLETED');
    span.setStatus(SpanStatusCode.OK);
    tracer.recordSpan(span);

    // Jaeger export
    const jaeger = span.toJaegerSpan();
    assert.equal(jaeger.traceID, span.traceId);
    assert.equal(jaeger.operationName, 'Scan Target Host');
    assert.ok(jaeger.logs.length >= 1);

    // Zipkin export
    const zipkin = span.toZipkinSpan('collector-service');
    assert.equal(zipkin.traceId, span.traceId);
    assert.equal(zipkin.localEndpoint.serviceName, 'collector-service');
  });

  test('Constructs complete distributed DAG trace tree with offsets and durations', () => {
    const tracer = new OpenTelemetryTracer('api-gateway');

    // 1. Root span
    const root = tracer.startSpan('HTTP POST /api/v1/scans', { kind: SpanKind.SERVER });

    // 2. Child span: Token Auth
    const authSpan = tracer.startSpan('Verify JWT Claims', { parent: root });
    authSpan.end();
    tracer.recordSpan(authSpan);

    // 3. Child span: Policy Evaluation
    const policySpan = tracer.startSpan('Query Policy Service', { parent: root });
    policySpan.end();
    tracer.recordSpan(policySpan);

    // 4. Nested child span: OPA Rego Engine
    const regoSpan = tracer.startSpan('Evaluate OPA Rules', { parent: policySpan });
    regoSpan.end();
    tracer.recordSpan(regoSpan);

    root.end();
    tracer.recordSpan(root);

    const tree = tracer.getTraceTree(root.traceId);
    assert.equal(tree.traceId, root.traceId);
    assert.equal(tree.totalSpans, 4);
    assert.equal(tree.rootOperation, 'HTTP POST /api/v1/scans');
    assert.equal(tree.tree.children.length, 2);
    assert.equal(tree.tree.children[1].children.length, 1);
    assert.equal(tree.tree.children[1].children[0].name, 'Evaluate OPA Rules');
  });
});
