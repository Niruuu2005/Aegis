/**
 * @aegis/logger - OpenTelemetry Distributed Tracing Engine (Domain 9.18)
 * Implements W3C TraceContext (traceparent), OTLP/Jaeger/Zipkin span modeling, and DAG tracing.
 */

import crypto from 'node:crypto';

export const SpanKind = {
  INTERNAL: 'INTERNAL',
  SERVER: 'SERVER',
  CLIENT: 'CLIENT',
  PRODUCER: 'PRODUCER',
  CONSUMER: 'CONSUMER'
};

export const SpanStatusCode = {
  UNSET: 'UNSET',
  OK: 'OK',
  ERROR: 'ERROR'
};

/**
 * OpenTelemetry Span model
 */
export class Span {
  constructor({
    name,
    traceId = null,
    spanId = null,
    parentSpanId = null,
    kind = SpanKind.INTERNAL,
    attributes = {}
  }) {
    this.name = name;
    this.traceId = traceId || crypto.randomBytes(16).toString('hex');
    this.spanId = spanId || crypto.randomBytes(8).toString('hex');
    this.parentSpanId = parentSpanId;
    this.kind = kind;
    this.attributes = { ...attributes };
    this.events = [];
    this.status = { code: SpanStatusCode.UNSET, message: '' };
    this.startTime = Date.now();
    this.endTime = null;
    this.durationMs = 0;
  }

  setAttribute(key, value) {
    this.attributes[key] = value;
    return this;
  }

  setAttributes(attrs) {
    Object.assign(this.attributes, attrs);
    return this;
  }

  addEvent(name, attributes = {}) {
    this.events.push({
      name,
      timestamp: Date.now(),
      attributes
    });
    return this;
  }

  setStatus(code, message = '') {
    this.status = { code, message };
    return this;
  }

  end() {
    if (!this.endTime) {
      this.endTime = Date.now();
      this.durationMs = Math.max(0, this.endTime - this.startTime);
    }
    return this;
  }

  /**
   * Formats into W3C traceparent header: 00-${traceId}-${spanId}-01
   */
  toTraceparent() {
    return `00-${this.traceId}-${this.spanId}-01`;
  }

  /**
   * Formats into Jaeger JSON model
   */
  toJaegerSpan() {
    return {
      traceID: this.traceId,
      spanID: this.spanId,
      operationName: this.name,
      references: this.parentSpanId ? [{ refType: 'CHILD_OF', traceID: this.traceId, spanID: this.parentSpanId }] : [],
      startTime: this.startTime * 1000, // microseconds
      duration: this.durationMs * 1000,
      tags: Object.entries(this.attributes).map(([key, value]) => ({ key, type: typeof value, value })),
      logs: this.events.map(e => ({
        timestamp: e.timestamp * 1000,
        fields: [{ key: 'event', value: e.name }, ...Object.entries(e.attributes).map(([k, v]) => ({ key: k, value: v }))]
      }))
    };
  }

  /**
   * Formats into Zipkin v2 model
   */
  toZipkinSpan(localServiceName = 'aegis-scm') {
    return {
      id: this.spanId,
      traceId: this.traceId,
      parentId: this.parentSpanId || undefined,
      name: this.name,
      kind: this.kind,
      timestamp: this.startTime * 1000,
      duration: this.durationMs * 1000,
      localEndpoint: { serviceName: localServiceName },
      tags: Object.fromEntries(Object.entries(this.attributes).map(([k, v]) => [k, String(v)]))
    };
  }
}

/**
 * OpenTelemetry Tracer Engine
 */
export class OpenTelemetryTracer {
  constructor(serviceName = 'aegis-service') {
    this.serviceName = serviceName;
    this.spanBuffer = [];
    this.maxBufferSize = 1000;
  }

  /**
   * Parses W3C traceparent header (version-traceId-spanId-traceFlags)
   */
  static parseTraceparent(header) {
    if (!header || typeof header !== 'string') return null;
    const match = header.trim().match(/^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i);
    if (!match) return null;
    return {
      traceId: match[1],
      parentSpanId: match[2],
      traceFlags: match[3]
    };
  }

  /**
   * Starts a new span
   */
  startSpan(name, { parent = null, traceparent = null, kind = SpanKind.INTERNAL, attributes = {} } = {}) {
    let traceId = null;
    let parentSpanId = null;

    if (parent instanceof Span) {
      traceId = parent.traceId;
      parentSpanId = parent.spanId;
    } else if (traceparent) {
      const parsed = OpenTelemetryTracer.parseTraceparent(traceparent);
      if (parsed) {
        traceId = parsed.traceId;
        parentSpanId = parsed.parentSpanId;
      }
    }

    const span = new Span({
      name,
      traceId,
      parentSpanId,
      kind,
      attributes: {
        'service.name': this.serviceName,
        ...attributes
      }
    });

    return span;
  }

  /**
   * Records a completed span to the in-memory buffer
   */
  recordSpan(span) {
    span.end();
    this.spanBuffer.push(span);
    if (this.spanBuffer.length > this.maxBufferSize) {
      this.spanBuffer.shift();
    }
    return span;
  }

  /**
   * Retrieves all spans for a specific traceId and constructs a DAG tree
   */
  getTraceTree(traceId) {
    const spans = this.spanBuffer.filter(s => s.traceId === traceId);
    if (spans.length === 0) return null;

    const rootSpan = spans.find(s => !s.parentSpanId) || spans[0];
    const totalDurationMs = Math.max(...spans.map(s => (s.endTime || s.startTime) - rootSpan.startTime), 0);

    const buildNode = (span) => {
      const children = spans.filter(s => s.parentSpanId === span.spanId).map(buildNode);
      const offsetMs = span.startTime - rootSpan.startTime;
      return {
        spanId: span.spanId,
        parentSpanId: span.parentSpanId,
        name: span.name,
        kind: span.kind,
        service: span.attributes['service.name'] || this.serviceName,
        status: span.status.code,
        offsetMs,
        durationMs: span.durationMs,
        attributes: span.attributes,
        events: span.events,
        children
      };
    };

    return {
      traceId,
      rootOperation: rootSpan.name,
      totalSpans: spans.length,
      totalDurationMs,
      tree: buildNode(rootSpan),
      spans
    };
  }

  /**
   * Lists recent distinct traces
   */
  listRecentTraces(limit = 20) {
    const traceMap = new Map();
    for (const span of this.spanBuffer) {
      if (!traceMap.has(span.traceId)) {
        traceMap.set(span.traceId, {
          traceId: span.traceId,
          rootOperation: span.name,
          startTime: span.startTime,
          spansCount: 1,
          status: span.status.code,
          durationMs: span.durationMs
        });
      } else {
        const t = traceMap.get(span.traceId);
        t.spansCount++;
        t.durationMs = Math.max(t.durationMs, (span.endTime || span.startTime) - t.startTime);
        if (span.status.code === SpanStatusCode.ERROR) t.status = SpanStatusCode.ERROR;
      }
    }
    return Array.from(traceMap.values()).reverse().slice(0, limit);
  }
}

export const globalTracer = new OpenTelemetryTracer('aegis-platform');
