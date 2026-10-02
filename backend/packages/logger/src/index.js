/**
 * @aegis/logger
 * Structured JSON logger with correlation ID tracking and secret masking.
 */

const LOG_LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

const CURRENT_LEVEL = (process.env.LOG_LEVEL || 'info').toLowerCase();
const CURRENT_WEIGHT = LOG_LEVELS[CURRENT_LEVEL] || LOG_LEVELS.info;

const SENSITIVE_KEYS = ['password', 'secret', 'token', 'authorization', 'credential', 'privatekey'];

function sanitize(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(sanitize);

  const clean = {};
  for (const [key, value] of Object.entries(obj)) {
    const isSensitive = SENSITIVE_KEYS.some(k => key.toLowerCase().includes(k));
    if (isSensitive) {
      clean[key] = '[REDACTED]';
    } else if (typeof value === 'object') {
      clean[key] = sanitize(value);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export function createLogger(serviceName = 'service') {
  function log(level, message, meta = {}) {
    if ((LOG_LEVELS[level] || 20) < CURRENT_WEIGHT) return;

    const payload = {
      timestamp: new Date().toISOString(),
      level: level.toUpperCase(),
      service: serviceName,
      message,
      correlationId: meta.correlationId || null,
      ...sanitize(meta)
    };

    const outStream = level === 'error' ? process.stderr : process.stdout;
    outStream.write(JSON.stringify(payload) + '\n');
  }

  return {
    debug: (msg, meta) => log('debug', msg, meta),
    info: (msg, meta) => log('info', msg, meta),
    warn: (msg, meta) => log('warn', msg, meta),
    error: (msg, meta) => log('error', msg, meta)
  };
}

export {
  Span,
  SpanKind,
  SpanStatusCode,
  OpenTelemetryTracer,
  globalTracer
} from './tracer.js';

