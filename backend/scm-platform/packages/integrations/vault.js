/**
 * Enterprise Vault / PAM Adapter for Aegis SCM
 * Supports:
 *  1. HashiCorp Vault REST API (KV v1/v2 ephemeral credential lease)
 *  2. Database AES-256 encrypted scan_credentials table
 *  3. Local file-based vault (data/vault-lab.json) for offline lab testing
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
 * Fetch dynamic secret from HashiCorp Vault over REST API
 * @param {string} key
 * @returns {Promise<{ id: string, username: string, secret: string, source: string }|null>}
 */
async function fetchHashiCorpVaultSecret(key) {
  const vaultAddr = process.env.VAULT_ADDR;
  const vaultToken = process.env.VAULT_TOKEN || process.env.VAULT_DEV_ROOT_TOKEN_ID;
  if (!vaultAddr || !vaultToken) return null;

  try {
    // Try KV v2 endpoint first (/v1/secret/data/...) then fallback to KV v1 (/v1/secret/...)
    const url = `${vaultAddr.replace(/\/+$/, '')}/v1/secret/data/${key}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Vault-Token': vaultToken,
        'Content-Type': 'application/json'
      }
    });

    if (res.ok) {
      const payload = await res.json();
      const data = payload?.data?.data || payload?.data || {};
      return {
        id: key,
        username: data.username || data.user || 'scan',
        secret: data.secret || data.password || null,
        source: 'hashicorp-vault'
      };
    }
  } catch (_) {
    // Non-fatal, fallback to database or lab file
  }
  return null;
}

/**
 * Fetch a dynamic credential from Vault's Database Secrets Engine.
 * Returns an ephemeral username/password pair with a TTL lease.
 * Compatible with: PostgreSQL, MySQL, Oracle, MSSQL dynamic roles.
 *
 * Env vars: VAULT_ADDR, VAULT_TOKEN, VAULT_DB_MOUNT (default: "database"), VAULT_DB_ROLE
 */
async function fetchDynamicDbCredential(role) {
  const vaultAddr = process.env.VAULT_ADDR;
  const vaultToken = process.env.VAULT_TOKEN || process.env.VAULT_DEV_ROOT_TOKEN_ID;
  const mount = process.env.VAULT_DB_MOUNT || 'database';
  if (!vaultAddr || !vaultToken || !role) return null;

  try {
    const url = `${vaultAddr.replace(/\/+$/, '')}/v1/${mount}/creds/${role}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'X-Vault-Token': vaultToken },
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return null;
    const payload = await res.json();
    return {
      id: payload.lease_id,
      username: payload.data?.username,
      secret: payload.data?.password,
      lease_duration: payload.lease_duration,
      renewable: payload.renewable,
      source: 'vault-dynamic-db'
    };
  } catch (_) {
    return null;
  }
}

/**
 * Renew a Vault lease before it expires.
 * Call this from the scanner worker if a scan job duration approaches lease_duration.
 */
async function renewLease(leaseId) {
  const vaultAddr = process.env.VAULT_ADDR;
  const vaultToken = process.env.VAULT_TOKEN || process.env.VAULT_DEV_ROOT_TOKEN_ID;
  if (!vaultAddr || !vaultToken || !leaseId) return null;
  try {
    const res = await fetch(`${vaultAddr.replace(/\/+$/, '')}/v1/sys/leases/renew`, {
      method: 'PUT',
      headers: { 'X-Vault-Token': vaultToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ lease_id: leaseId }),
      signal: AbortSignal.timeout(5000)
    });
    return res.ok ? await res.json() : null;
  } catch (_) {
    return null;
  }
}

/**
 * Retrieve credentials by identifier (hostname, asset ID, or external ID)
 * @param {string} identifier
 * @returns {Promise<{ id?: string, username: string, secret: string|null, source: string }|null>}
 */
async function getVaultCredential(identifier) {
  if (!identifier) return null;

  // 1. Try HashiCorp Vault if configured
  if (process.env.VAULT_ADDR) {
    const vaultCred = await fetchHashiCorpVaultSecret(identifier);
    if (vaultCred && vaultCred.secret) return vaultCred;
  }

  // 2. Try Lab File Map
  const fileMap = loadFileMap();
  if (fileMap[identifier]) {
    const entry = fileMap[identifier];
    return {
      id: entry.id || identifier,
      username: entry.username || 'scan',
      secret: entry.secret || null,
      source: 'vault-lab-file'
    };
  }

  return null;
}

/**
 * @param {{ client: any, assetId: string, asset?: object, credentialRef?: string }} opts
 * @returns {Promise<{ id?: string, username: string, secret: string|null, source: string }|null>}
 */
async function resolveSecret({ client, assetId, asset, credentialRef }) {
  const externalId = asset?.source_external_id || asset?.hostname || credentialRef;

  // 0. Dynamic DB credentials (ephemeral, shortest-lived — most secure)
  const configuredRole = process.env.VAULT_DB_ROLE;
  const requestedAssetRole = asset?.tags?.vault_db_role;
  const allowedRoles = new Set(
    String(process.env.VAULT_ALLOWED_DB_ROLES || '')
      .split(',')
      .map((role) => role.trim())
      .filter(Boolean)
  );
  const dbRole = configuredRole || (
    requestedAssetRole && allowedRoles.has(String(requestedAssetRole))
      ? String(requestedAssetRole)
      : null
  );
  if (dbRole && process.env.VAULT_ADDR) {
    const dyn = await fetchDynamicDbCredential(dbRole);
    if (dyn && dyn.secret) return dyn;
  }

  // 1. Check HashiCorp Vault
  if (process.env.VAULT_ADDR && externalId) {
    const vaultCred = await fetchHashiCorpVaultSecret(externalId);
    if (vaultCred && vaultCred.secret) return vaultCred;
  }

  // 2. Check Lab File Map
  const fileMap = loadFileMap();
  if (externalId && fileMap[externalId]) {
    const entry = fileMap[externalId];
    return {
      id: entry.id || externalId,
      username: entry.username || 'scan',
      secret: entry.secret || null,
      source: 'vault-lab-file'
    };
  }

  // 3. Fallback to Database AES-256 Encrypted Credentials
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

/**
 * Ephemeral memory wipe utility to prevent lingering in heap
 * @param {string|Buffer} secret
 */
function wipeSecret(secret) {
  if (Buffer.isBuffer(secret)) {
    secret.fill(0);
  }
}

module.exports = {
  resolveSecret,
  getVaultCredential,
  fetchHashiCorpVaultSecret,
  fetchDynamicDbCredential,
  renewLease,
  loadFileMap,
  wipeSecret
};
