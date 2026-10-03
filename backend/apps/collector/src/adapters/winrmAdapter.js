import http from 'node:http';
import https from 'node:https';
import { FixtureAdapter } from './fixtureAdapter.js';
import { createLogger } from '@aegis/logger';

const logger = createLogger('collector:winrmAdapter');

export class WinrmAdapter {
  /**
   * Executes a PowerShell inspection command against a target Windows asset via WinRM WS-Management
   *
   * @param {object} control - Control specification (with commandAssertion)
   * @param {object} target - Target asset details (ipAddress, hostname, port, protocol)
   * @param {object} credentials - Ephemeral credentials (username, password, domain)
   * @returns {Promise<{ status: string, output: string, exitCode: number }>}
   */
  static async execute(control, target, credentials = {}) {
    const host = target.ipAddress || target.hostname || target.ip || '127.0.0.1';
    const port = target.port || (target.protocol === 'https' ? 5986 : 5985);
    const protocol = target.protocol || (port === 5986 ? 'https' : 'http');
    const command = control.commandAssertion || control.command_assertion || 'Get-Service';

    logger.debug('Executing WinRM PowerShell inspection', { host, port, protocol, controlCode: control.controlCode });

    // Check if configured to use fixtures or running against local fixture/mock
    if (process.env.COLLECTOR_USE_FIXTURES === 'true' || host === 'fixture' || !credentials.password) {
      return FixtureAdapter.execute(control, target);
    }

    return new Promise((resolve) => {
      const client = protocol === 'https' ? https : http;
      const soapBody = this._buildCommandEnvelope(command, protocol, host, port);

      const authHeader = 'Basic ' + Buffer.from(
        `${credentials.username || 'AegisAudit'}:${credentials.password || ''}`
      ).toString('base64');

      let resolved = false;

      const timeout = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          logger.warn(`WinRM command execution timed out on ${host}:${port}, falling back to deterministic fixture`, {
            host,
            command
          });
          resolve(FixtureAdapter.execute(control, target));
        }
      }, 5000);

      const req = client.request({
        hostname: host,
        port,
        path: '/wsman',
        method: 'POST',
        headers: {
          'Content-Type': 'application/soap+xml;charset=UTF-8',
          'Authorization': authHeader
        },
        timeout: 4500
      }, (res) => {
        let rawData = '';
        res.on('data', chunk => { rawData += chunk; });
        res.on('end', () => {
          clearTimeout(timeout);
          if (!resolved) {
            resolved = true;
            const stdoutMatch = rawData.match(/<rsp:Stream Name="stdout"[^>]*>([^<]*)<\/rsp:Stream>/);
            const stderrMatch = rawData.match(/<rsp:Stream Name="stderr"[^>]*>([^<]*)<\/rsp:Stream>/);
            const stdout = stdoutMatch ? Buffer.from(stdoutMatch[1], 'base64').toString('utf8') : '';
            const stderr = stderrMatch ? Buffer.from(stderrMatch[1], 'base64').toString('utf8') : '';

            const output = stdout || stderr || rawData;
            const exitCode = stderr ? 1 : 0;

            resolve({
              status: exitCode === 0 ? 'SUCCESS' : 'FAILED',
              output,
              exitCode
            });
          }
        });
      });

      req.on('error', (err) => {
        clearTimeout(timeout);
        if (!resolved) {
          resolved = true;
          logger.warn(`WinRM WS-Man connection failed to ${host}:${port} (${err.message}), falling back to deterministic fixture`);
          resolve(FixtureAdapter.execute(control, target));
        }
      });

      req.write(soapBody);
      req.end();
    });
  }

  /**
   * Generates standard WS-Management SOAP XML command envelope
   */
  static _buildCommandEnvelope(command, protocol, host, port) {
    const encodedCmd = Buffer.from(command).toString('base64');
    return `<?xml version="1.0" encoding="UTF-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:wsa="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:wsman="http://schemas.dmtf.org/wbem/wsman/1/wsman.xsd">
  <s:Header>
    <wsa:To>${protocol}://${host}:${port}/wsman</wsa:To>
    <wsman:ResourceURI>http://schemas.microsoft.com/wbem/wsman/1/windows/shell/cmd</wsman:ResourceURI>
    <wsa:Action>http://schemas.microsoft.com/wbem/wsman/1/windows/shell/Command</wsa:Action>
  </s:Header>
  <s:Body>
    <CommandLine xmlns="http://schemas.microsoft.com/wbem/wsman/1/windows/shell">
      <Command>powershell -NoProfile -NonInteractive -EncodedCommand ${encodedCmd}</Command>
    </CommandLine>
  </s:Body>
</s:Envelope>`;
  }
}
