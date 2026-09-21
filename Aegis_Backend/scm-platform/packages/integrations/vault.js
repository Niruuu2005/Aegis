/**
 * Lab vault/PAM adapter — swap-ready interface for Hashicorp/Azure later.
 * Default: decrypt scan_credentials OR read data/vault-lab.json by source_external_id.
 */
const fs = require('node:fs');
const path = require('node:path');
const { decryptSecret } = require('../../apps/api-server/src/crypto');

function loadFileMap() {
  const filePath = process.env.VAULT_LAB_FILE
    || path.resolve(__dirname, '../../data/vault-lab.json');
  try {
    if (!fs.existsSync(filePath)) return {};
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return {};
  }
}

/**
 * @param {{ client: any, assetId: string, asset?: object, credentialRef?: string }} opts
 * @returns {Promise<{ id?: string, username: string, secret: string|null, source: string }|null>}
 */
async function resolveSecret({ client, assetId, asset, credentialRef }) {
  const fileMap = loadFileMap();
  const externalId = asset?.source_external_id || credentialRef;
  if (externalId && fileMap[externalId]) {
    const entry = fileMap[externalId];
    return {
      id: entry.id || externalId,
      username: entry.username || 'scan',
      secret: entry.secret || null,
      source: 'vault-lab-file'
    };
  }

  if (!client) return null;
  const res = await client.query(
    'SELECT id, username, secret_encrypted FROM scan_credentials WHERE asset_id = $1 ORDER BY created_at DESC LIMIT 1',
    [assetId]
  );
  if (!res.rows[0]) return null;
  try {
    return {
      id: res.rows[0].id,
      username: res.rows[0].username,
      secret: decryptSecret(res.rows[0].secret_encrypted),
      source: 'scan_credentials'
    };
  } catch (err) {
    return {
      id: res.rows[0].id,
      username: res.rows[0].username,
      secret: null,
      source: 'scan_credentials',
      error: err.message
    };
  }
}

module.exports = {
  resolveSecret,
  loadFileMap
};
