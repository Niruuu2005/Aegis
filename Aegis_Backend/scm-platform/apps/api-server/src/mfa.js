/**
 * TOTP helpers for privileged MFA (lab).
 * Uses HMAC-SHA1 6-digit codes, 30s window (RFC 6238 subset).
 */
const { createHmac, randomBytes } = require('node:crypto');

function base32Encode(buf) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}

function base32Decode(str) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = String(str).toUpperCase().replace(/=+$/, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of cleaned) {
    const idx = alphabet.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateSecret() {
  return base32Encode(randomBytes(20));
}

function hotp(secretBase32, counter) {
  const key = base32Decode(secretBase32);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = ((hmac[offset] & 0x7f) << 24)
    | ((hmac[offset + 1] & 0xff) << 16)
    | ((hmac[offset + 2] & 0xff) << 8)
    | (hmac[offset + 3] & 0xff);
  return String(code % 1000000).padStart(6, '0');
}

function totp(secretBase32, at = Date.now(), window = 0) {
  const counter = Math.floor(at / 1000 / 30) + window;
  return hotp(secretBase32, counter);
}

function verifyTotp(secretBase32, token, window = 1) {
  const code = String(token || '').trim();
  if (!/^\d{6}$/.test(code)) return false;
  for (let w = -window; w <= window; w += 1) {
    if (totp(secretBase32, Date.now(), w) === code) return true;
  }
  return false;
}

const LAB_ADMIN_TOTP_SECRET = 'JBSWY3DPEHPK3PXP'; // Documented lab seed

module.exports = {
  generateSecret,
  totp,
  verifyTotp,
  base32Encode,
  LAB_ADMIN_TOTP_SECRET
};
