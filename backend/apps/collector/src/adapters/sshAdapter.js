import { Client } from 'ssh2';
import { createLogger } from '@aegis/logger';
import { FixtureAdapter } from './fixtureAdapter.js';

const logger = createLogger('collector:sshAdapter');

export class SshAdapter {
  static async execute(control, target, credentials = {}) {
    const host = target.ipAddress || target.hostname || target.ip || '127.0.0.1';
    const port = target.port || 22;
    const command = control.commandAssertion || control.command_assertion || 'echo compliant';

    // If configured to use fixture or if target is local mock/fixture or using mock test credentials
    if (
      process.env.COLLECTOR_USE_FIXTURES === 'true' ||
      host === 'fixture' ||
      credentials.privateKey === 'MOCK_EPHEMERAL_SSH_PRIVATE_KEY' ||
      credentials.source === 'IN_MEMORY_SYNTHESIZED' ||
      credentials.source === 'IN_MEMORY_FALLBACK' ||
      (typeof credentials.privateKey === 'string' && credentials.privateKey.includes('mock_'))
    ) {
      return FixtureAdapter.execute(control, target);
    }

    if (!credentials.privateKey && !credentials.password) {
      return {
        status: 'FAILED',
        output: `No credentials provided for target ${host}:${port}`,
        exitCode: 255
      };
    }

    return new Promise((resolve) => {
      const conn = new Client();
      let stdout = '';
      let stderr = '';
      let resolved = false;

      const timeout = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          conn.end();
          logger.warn('SSH command execution timed out', { host, command });
          resolve({
            status: 'FAILED',
            output: `SSH connection timed out after 5000ms to ${host}:${port}`,
            exitCode: 124
          });
        }
      }, 5000);

      conn.on('ready', () => {
        conn.exec(command, (err, stream) => {
          if (err) {
            clearTimeout(timeout);
            if (!resolved) {
              resolved = true;
              conn.end();
              resolve({
                status: 'ERROR',
                output: err.message,
                exitCode: 1
              });
            }
            return;
          }

          stream.on('close', (code) => {
            clearTimeout(timeout);
            if (!resolved) {
              resolved = true;
              conn.end();
              resolve({
                status: code === 0 ? 'SUCCESS' : 'FAILED',
                output: stdout || stderr,
                exitCode: code
              });
            }
          }).on('data', (data) => {
            stdout += data.toString();
          }).stderr.on('data', (data) => {
            stderr += data.toString();
          });
        });
      });

      conn.on('error', (err) => {
        clearTimeout(timeout);
        if (!resolved) {
          resolved = true;
          logger.warn(`SSH connection error to ${host}:${port} (${err.message})`);
          resolve({
            status: 'FAILED',
            output: `SSH connection error to ${host}:${port}: ${err.message}`,
            exitCode: 255
          });
        }
      });

      try {
        conn.connect({
          host,
          port,
          username: credentials.username || 'aegis-audit',
          privateKey: credentials.privateKey,
          password: credentials.password,
          readyTimeout: 3000
        });
      } catch (err) {
        clearTimeout(timeout);
        resolve({
          status: 'FAILED',
          output: `SSH connect exception: ${err.message}`,
          exitCode: 255
        });
      }
    });
  }
}
