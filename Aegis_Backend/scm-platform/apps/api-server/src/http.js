const { randomUUID } = require('node:crypto');

function requestIdFrom(req) {
  return req.headers['x-request-id'] || randomUUID();
}

function sendJson(res, statusCode, body, requestId) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
    'X-Request-Id': requestId
  });
  res.end(payload);
}

function success(res, requestId, data, statusCode = 200, extra = {}) {
  sendJson(res, statusCode, {
    data,
    ...extra,
    meta: {
      request_id: requestId,
      timestamp: new Date().toISOString()
    }
  }, requestId);
}

function error(res, requestId, statusCode, code, message, details = []) {
  sendJson(res, statusCode, {
    error: {
      code,
      message,
      details
    },
    meta: {
      request_id: requestId
    }
  }, requestId);
}

function readBody(req, limitBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(Object.assign(new Error('request body too large'), { code: 'BODY_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw.trim()) {
    return {};
  }

  try {
    return JSON.parse(raw);
  } catch (err) {
    throw Object.assign(new Error('invalid JSON body'), { code: 'INVALID_JSON' });
  }
}

module.exports = {
  error,
  readJson,
  requestIdFrom,
  sendJson,
  success
};
