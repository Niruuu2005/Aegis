const { createCipheriv, createDecipheriv, randomBytes, createHash } = require('node:crypto');

function getKey() {
  const hex = process.env.CREDENTIAL_KEY || '';
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error('CREDENTIAL_KEY must be a 64-char hex string (32 bytes)');
  }
  return Buffer.from(hex, 'hex');
}

function encryptSecret(plaintext) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(payload) {
  const [ivHex, tagHex, dataHex] = String(payload).split(':');
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('invalid encrypted secret format');
  }
  const decipher = createDecipheriv('aes-256-gcm', getKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
}

function hashEvidence(value) {
  const canonical = JSON.stringify(value, Object.keys(value || {}).sort());
  return createHash('sha256').update(canonical).digest('hex');
}

function maskSecrets(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const SENSITIVE = /password|secret|token|key|credential/i;
  if (Array.isArray(obj)) return obj.map(maskSecrets);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE.test(k)) {
      out[k] = '***';
    } else if (v && typeof v === 'object') {
      out[k] = maskSecrets(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

module.exports = {
  encryptSecret,
  decryptSecret,
  hashEvidence,
  maskSecrets
};
