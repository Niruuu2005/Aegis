const SECRET_KEY_PATTERN = /(password|secret|token|private_key|apikey|api_key|credential)/i;

function redact(value) {
  if (Array.isArray(value)) {
    return value.map(redact);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [
        key,
        SECRET_KEY_PATTERN.test(key) ? '[REDACTED]' : redact(child)
      ])
    );
  }

  return value;
}

function createLogger({ service = 'api-server' } = {}) {
  function write(level, message, fields = {}) {
    const payload = {
      timestamp: new Date().toISOString(),
      level,
      service,
      message,
      ...redact(fields)
    };

    const line = JSON.stringify(payload);
    if (level === 'ERROR') {
      console.error(line);
      return;
    }
    console.log(line);
  }

  return {
    debug: (message, fields) => write('DEBUG', message, fields),
    info: (message, fields) => write('INFO', message, fields),
    warn: (message, fields) => write('WARN', message, fields),
    error: (message, fields) => write('ERROR', message, fields)
  };
}

module.exports = {
  createLogger,
  redact
};
