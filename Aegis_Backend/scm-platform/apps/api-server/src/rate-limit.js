/**
 * In-memory token-bucket rate limiter (per key).
 * Redis can replace this later.
 */
const buckets = new Map();

function rateLimit({ key, limit = 20, windowMs = 60000 }) {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now - bucket.windowStart >= windowMs) {
    bucket = { windowStart: now, count: 0 };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { allowed: false, retryAfterMs: windowMs - (now - bucket.windowStart) };
  }
  return { allowed: true, remaining: limit - bucket.count };
}

function resetRateLimits() {
  buckets.clear();
}

module.exports = {
  rateLimit,
  resetRateLimits
};
