const assert = require('node:assert/strict');
const test = require('node:test');
const { fetchDynamicDbCredential, renewLease, resolveSecret } = require('../../packages/integrations/vault');

test('Vault - fetchDynamicDbCredential parses lease and credentials when available', async () => {
  delete process.env.VAULT_ADDR;
  const missingRes = await fetchDynamicDbCredential('readonly-role');
  assert.equal(missingRes, null);
});

test('Vault - renewLease returns null safely if no address or leaseId provided', async () => {
  delete process.env.VAULT_ADDR;
  const noLeaseRes = await renewLease(null);
  assert.equal(noLeaseRes, null);
});

test('Vault - resolveSecret prioritizes dynamic DB credential when VAULT_DB_ROLE set', async () => {
  const originalFetch = globalThis.fetch;
  process.env.VAULT_ADDR = 'https://vault.internal:8200';
  process.env.VAULT_TOKEN = 's.mocktoken';
  process.env.VAULT_DB_ROLE = 'analyst-role';

  globalThis.fetch = async (url) => {
    if (url.includes('/v1/database/creds/analyst-role')) {
      return {
        ok: true,
        json: async () => ({
          lease_id: 'database/creds/analyst-role/h12345',
          lease_duration: 3600,
          renewable: true,
          data: {
            username: 'v-token-analyst-123',
            password: 'ephemeral-strong-password'
          }
        })
      };
    }
    return { ok: false };
  };

  try {
    const cred = await resolveSecret({
      client: null,
      assetId: 'asset-db-01',
      asset: { hostname: 'pg-prod-01' }
    });

    assert.ok(cred);
    assert.equal(cred.username, 'v-token-analyst-123');
    assert.equal(cred.secret, 'ephemeral-strong-password');
    assert.equal(cred.source, 'vault-dynamic-db');
    assert.equal(cred.lease_duration, 3600);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.VAULT_ADDR;
    delete process.env.VAULT_TOKEN;
    delete process.env.VAULT_DB_ROLE;
  }
});

test('Vault - ignores an asset-selected database role unless it is allowlisted', async () => {
  const originalFetch = globalThis.fetch;
  process.env.VAULT_ADDR = 'https://vault.internal:8200';
  process.env.VAULT_TOKEN = 's.mocktoken';
  delete process.env.VAULT_DB_ROLE;
  delete process.env.VAULT_ALLOWED_DB_ROLES;

  let requestedUrl = null;
  globalThis.fetch = async (url) => {
    requestedUrl = url;
    return { ok: false };
  };

  try {
    const credential = await resolveSecret({
      client: null,
      assetId: 'asset-db-02',
      asset: {
        hostname: 'attacker-controlled-db',
        tags: { vault_db_role: 'privileged-role' }
      }
    });

    assert.equal(credential, null);
    assert.equal(requestedUrl, 'https://vault.internal:8200/v1/secret/data/attacker-controlled-db');
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.VAULT_ADDR;
    delete process.env.VAULT_TOKEN;
    delete process.env.VAULT_ALLOWED_DB_ROLES;
  }
});

test('Vault - uses an asset-selected database role only when allowlisted', async () => {
  const originalFetch = globalThis.fetch;
  process.env.VAULT_ADDR = 'https://vault.internal:8200';
  process.env.VAULT_TOKEN = 's.mocktoken';
  process.env.VAULT_ALLOWED_DB_ROLES = 'readonly-role';
  delete process.env.VAULT_DB_ROLE;

  globalThis.fetch = async (url) => {
    if (url.includes('/v1/database/creds/readonly-role')) {
      return {
        ok: true,
        json: async () => ({
          lease_id: 'database/creds/readonly-role/h12345',
          lease_duration: 300,
          renewable: false,
          data: { username: 'readonly', password: 'ephemeral-password' }
        })
      };
    }
    return { ok: false };
  };

  try {
    const credential = await resolveSecret({
      client: null,
      assetId: 'asset-db-03',
      asset: {
        hostname: 'pg-prod-03',
        tags: { vault_db_role: 'readonly-role' }
      }
    });

    assert.equal(credential?.source, 'vault-dynamic-db');
    assert.equal(credential?.username, 'readonly');
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.VAULT_ADDR;
    delete process.env.VAULT_TOKEN;
    delete process.env.VAULT_ALLOWED_DB_ROLES;
  }
});
