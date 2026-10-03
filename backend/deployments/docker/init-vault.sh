#!/bin/sh
set -e

# Initializes HashiCorp Vault with AppRole authentication and KV v2 secret paths
echo "Initializing HashiCorp Vault for AEGIS SCM..."

export VAULT_ADDR="http://127.0.0.1:8200"
export VAULT_TOKEN="${VAULT_DEV_ROOT_TOKEN_ID:-aegis-vault-root-token}"

# Wait for Vault to be ready
until vault status > /dev/null 2>&1; do
  echo "Waiting for Vault to respond..."
  sleep 1
done

echo "Vault is operational. Configuring KV v2 secrets engine..."
vault secrets enable -path=secret kv-v2 2>/dev/null || echo "KV v2 engine already enabled."

echo "Enabling AppRole authentication..."
vault auth enable approle 2>/dev/null || echo "AppRole auth already enabled."

echo "Creating aegis-access policy..."
vault policy write aegis-policy - <<EOF
path "secret/data/aegis/*" {
  capabilities = ["read", "list"]
}
path "secret/metadata/aegis/*" {
  capabilities = ["read", "list"]
}
path "sys/leases/revoke" {
  capabilities = ["update"]
}
EOF

echo "Configuring aegis-role AppRole..."
vault write auth/approle/role/aegis-role \
  token_policies="aegis-policy" \
  token_ttl=1h \
  token_max_ttl=4h \
  secret_id_ttl=0

vault write auth/approle/role/aegis-role/role-id role_id="aegis-control-plane"
vault write -f auth/approle/role/aegis-role/custom-secret-id secret_id="aegis-secret-token"

echo "Seeding initial fleet credentials..."
vault kv put secret/aegis/fleet/linux/aegis-lab-linux \
  username="aegis-audit" \
  port=2222 \
  platform="linux" \
  private_key="-----BEGIN OPENSSH PRIVATE KEY-----\nbW9ja19rZXlfZm9yX2FlZ2lzX2xhYl9saW51eA==\n-----END OPENSSH PRIVATE KEY-----"

vault kv put secret/aegis/fleet/windows/aegis-win-server \
  username="AegisAudit" \
  password="SecureAuditPassword123!" \
  domain="WORKGROUP" \
  port=5985 \
  platform="windows"

vault kv put secret/aegis/fleet/linux/target-rhel \
  username="aegis-audit" \
  password="aegis-audit-123" \
  port=2223 \
  platform="rhel"

vault kv put secret/aegis/fleet/windows/target-windows \
  username="aegis-audit" \
  password="aegis-audit-123" \
  port=5985 \
  ssh_port=2224 \
  domain="CORP.AEGIS.INTERNAL" \
  platform="windows"

vault kv put secret/aegis/fleet/database/target-postgres \
  username="aegis-audit" \
  password="aegis-audit-123" \
  port=2225 \
  db_port=5434 \
  platform="postgres"

vault kv put secret/aegis/fleet/network/target-appliance \
  username="aegis-audit" \
  password="aegis-audit-123" \
  port=2226 \
  platform="network-appliance"

vault kv put secret/aegis/fleet/k8s/target-k8s-node \
  username="aegis-audit" \
  password="aegis-audit-123" \
  port=2227 \
  platform="kubernetes"

vault kv put secret/aegis/fleet/root/aegis-lab-linux \
  username="root" \
  port=2222 \
  platform="linux" \
  justification_required="true" \
  private_key="-----BEGIN OPENSSH PRIVATE KEY-----\nbW9ja19yb290X2VlbWVyZ2VuY3lfa2V5\n-----END OPENSSH PRIVATE KEY-----"

echo "HashiCorp Vault initialization for AEGIS SCM complete."
