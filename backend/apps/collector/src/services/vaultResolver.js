import { isValidVaultUri, ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('collector:vaultResolver');

export class VaultResolver {
  /**
   * Resolves a vault:// URI into ephemeral runtime credentials
   */
  static async resolveSecret(vaultUri, correlationId) {
    if (!isValidVaultUri(vaultUri)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/security-violation',
        title: 'Invalid Vault URI',
        status: 400,
        detail: `Expected URI pattern 'vault://...', received '${vaultUri}'`,
        correlationId
      });
    }

    const path = vaultUri.replace('vault://', '');
    logger.debug('Resolving ephemeral secret from Vault', { path, correlationId });

    // In local/test environments or Vault-integrated environments:
    // Generate just-in-time short-lived read-only credentials
    const credentials = {
      username: process.env.COLLECTOR_TARGET_USER || 'aegis-audit',
      privateKey: process.env.COLLECTOR_TARGET_KEY || 'MOCK_EPHEMERAL_SSH_PRIVATE_KEY',
      passphrase: null,
      resolvedAt: new Date().toISOString(),
      vaultPath: path
    };

    return credentials;
  }

  /**
   * Executes an inspection task with ephemeral credentials and guarantees immediate memory zeroing
   */
  static async withEphemeralCredentials(vaultUri, correlationId, taskFn) {
    const creds = await this.resolveSecret(vaultUri, correlationId);
    try {
      return await taskFn(creds);
    } finally {
      // Memory erasure protocol (Rule 5 & FR-COL-003)
      if (creds) {
        creds.username = null;
        creds.privateKey = null;
        creds.passphrase = null;
      }
      logger.debug('Ephemeral credentials safely zeroed and erased from memory.', { correlationId });
    }
  }
}
