const { createHash } = require('node:crypto');
const db = require('./db');

async function withIdempotency(req, res, { operation, actor, requestId, execute }) {
  const key = req.headers['idempotency-key'];
  if (!key) {
    return await execute();
  }

  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const requestHash = createHash('sha256').update(rawBody).digest('hex');

  const existing = await db.query('SELECT * FROM idempotency_keys WHERE key = $1', [key]);
  if (existing.rows[0]) {
    const record = existing.rows[0];
    if (record.request_hash !== requestHash || record.operation !== operation) {
      const { error } = require('./http');
      error(res, requestId, 409, 'CONFLICT', 'idempotency key reused with different request payload');
      return true; // handled
    }
    
    res.writeHead(record.response_status, {
      'Content-Type': 'application/json',
      'X-Request-Id': requestId
    });
    res.end(JSON.stringify(record.response_body));
    return true; // handled
  }

  // Intercept the res.end to save the response
  const originalEnd = res.end;
  const originalWriteHead = res.writeHead;
  let responseBody = null;
  let responseStatus = 200;

  res.writeHead = function(statusCode, headers) {
    responseStatus = statusCode;
    return originalWriteHead.apply(res, arguments);
  };

  res.end = function(chunk, encoding, callback) {
    if (chunk) {
      try {
        responseBody = JSON.parse(chunk.toString());
      } catch (e) {
        responseBody = chunk.toString();
      }
    }
    
    // Save to db
    if (responseStatus < 500) {
      db.query(
        'INSERT INTO idempotency_keys (key, operation, actor_id, request_hash, response_status, response_body) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING',
        [key, operation, actor ? actor.id : null, requestHash, responseStatus, JSON.stringify(responseBody)]
      ).catch(() => {});
    }
    
    return originalEnd.apply(res, arguments);
  };

  await execute();
  return true;
}

module.exports = { withIdempotency };
