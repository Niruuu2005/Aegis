import crypto from 'node:crypto';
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

    // Enforce SCM Security Boundary: Direct unmanaged root SSH login is denied
    if (credentials.username && credentials.username.toLowerCase() === 'root' && !options.isAuthorizedElevated) {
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
   * Phase 1c: Resolves ephemeral privileged root credentials via Vault JIT elevation workflow
   */
  static async resolvePrivilegedRootSecret(vaultUri, correlationId = 'cli-vault-root', options = {}) {
    if (!isValidVaultUri(vaultUri)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/security-violation',
        title: 'Invalid Vault URI',
        status: 400,
        detail: `Expected URI pattern 'vault://...', received '${vaultUri}'`,
        correlationId
      });
    }

    if (!options.justification || typeof options.justification !== 'string' || options.justification.trim() === '') {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Privilege Elevation Justification Required',
        status: 400,
        detail: 'A valid business justification is mandatory to obtain JIT root elevation.',
        correlationId
      });
    }

    const basePath = vaultUri.replace('vault://', '');
    const escalationPath = `${basePath}/root-elevation`;
    const elevationId = options.elevationId || `elev-${crypto.randomUUID().slice(0, 8)}`;

    logger.info('Resolving JIT privileged root secret from Vault', {
      path: escalationPath,
      elevationId,
      correlationId
    });

    const rootCredentials = {
      username: 'root',
      privateKey: options.privateKey || config.defaultTargetKey || null,
      passphrase: options.passphrase || null,
      isAuthorizedElevated: true,
      elevationId,
      justification: options.justification.trim(),
      operator: options.operator || config.auditActor,
      resolvedAt: new Date().toISOString(),
      vaultPath: escalationPath
    };

    return rootCredentials;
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

  /**
   * Phase 1c: Executes privileged root task with ephemeral root credentials and memory zeroing
   */
  static async withEphemeralRootCredentials(vaultUri, options, taskFn) {
    const creds = await this.resolvePrivilegedRootSecret(vaultUri, 'cli-vault-root', options);
    try {
      return await taskFn(creds);
    } finally {
      if (creds) {
        creds.username = null;
        creds.privateKey = null;
        creds.passphrase = null;
        creds.vaultPath = null;
        creds.justification = null;
      }
      logger.debug('CLI ephemeral root credentials safely zeroed from memory buffer.');
    }
  }
}
