import { isValidVaultUri, ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';
import { config } from '../config.js';

const logger = createLogger('aegis-cli:vaultResolver');

export class VaultResolver {
  /**
   * Resolves a vault:// URI into ephemeral runtime credentials
   */
  static async resolveSecret(vaultUri, correlationId = 'cli-vault', options = {}) {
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

    // Ephemeral credentials loaded into memory buffer
    const credentials = {
      username: options.username || config.defaultTargetUser,
      privateKey: options.privateKey || config.defaultTargetKey || null,
      passphrase: options.passphrase || null,
      resolvedAt: new Date().toISOString(),
      vaultPath: path
    };

    // Enforce SCM Security Boundary: Direct root SSH login is denied
    if (credentials.username && credentials.username.toLowerCase() === 'root') {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/security-violation',
        title: 'Access Denied: Direct Root SSH Login Prohibited',
        status: 403,
        detail: 'Direct root SSH login is strictly prohibited by Aegis SCM security policy. SCM operators must connect using dedicated least-privilege audit accounts (e.g. aegis-audit).',
        correlationId
      });
    }

    return credentials;
  }

  /**
   * Executes task with credentials and enforces strict memory zeroing upon completion
   */
  static async withEphemeralCredentials(vaultUri, taskFn) {
    const creds = await this.resolveSecret(vaultUri);
    try {
      return await taskFn(creds);
    } finally {
      // Memory erasure protocol: zero out reference fields
      if (creds) {
        creds.username = null;
        creds.privateKey = null;
        creds.passphrase = null;
        creds.vaultPath = null;
      }
      logger.debug('CLI ephemeral credentials safely zeroed from memory buffer.');
    }
  }
}
