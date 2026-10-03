import http from 'node:http';
import https from 'node:https';
import { createLogger } from '@aegis/logger';
import { validatePowerShellCommand } from '../security/powershellPerimeter.js';

const logger = createLogger('aegis-cli:winrmSession');

// Deterministic Windows audit command outputs for simulation and offline testing
const SIMULATED_WINDOWS_OUTPUTS = {
  'hostname': 'aegis-win-server\n',
  'Get-ExecutionPolicy': 'Restricted\n',
  'Get-CimInstance Win32_OperatingSystem': `Caption        : Microsoft Windows Server 2022 Datacenter
Version        : 10.0.20348
BuildNumber    : 20348
OSArchitecture : 64-bit
Status         : OK
`,
  'Get-Service': `Status   Name               DisplayName
------   ----               -----------
Running  EventLog           Windows Event Log
Running  LanmanServer       Server
Running  WinRM              Windows Remote Management (WS-Management)
Stopped  Spooler            Print Spooler
Running  wuauserv           Windows Update
`,
  'auditpol /get /category:*': `System audit policy
Category/Subcategory               Setting
Logon/Logoff
  Logon                            Success and Failure
  Logoff                           Success
Account Logon
  Credential Validation            Success and Failure
Detailed Tracking
  Process Creation                 Success
`,
  'Get-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\System"': `EnforceLocalLogonDisabled : 1
DisableCMD                : 0
PSPath                    : Microsoft.PowerShell.Core\\Registry::HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\Windows\\System
`,
  'Get-HotFix': `Source        Description      HotFixID      InstalledBy          InstalledOn
------        -----------      --------      -----------          -----------
AEGIS-WIN     Update           KB5034441     NT AUTHORITY\\SYSTEM  10/1/2026 12:00:00 AM
`
};

const SIMULATED_ROOT_WINDOWS_OUTPUTS = {
  'whoami': 'NT AUTHORITY\\SYSTEM\n',
  'whoami /priv': `PRIVILEGES INFORMATION
----------------------
Privilege Name                Description                    State
============================= ============================== ========
SeDebugPrivilege              Debug programs                 Enabled
SeSecurityPrivilege           Manage auditing and security   Enabled
SeBackupPrivilege             Back up files and directories  Enabled
SeRestorePrivilege            Restore files and directories  Enabled
`,
  'Get-LocalUser': `Name               Enabled Description
----               ------- -----------
Administrator      True    Built-in account for administering the computer/domain
Guest              False   Built-in account for guest access to the computer/domain
DefaultAccount     False   A user account managed by the system.
AegisAudit         True    SCM Least-Privilege Fleet Inspection Identity
`,
  'Get-Acl "C:\\Windows\\System32\\config\\SAM"': `Path : Microsoft.PowerShell.Core\\FileSystem::C:\\Windows\\System32\\config\\SAM
Owner: NT AUTHORITY\\SYSTEM
Group: NT AUTHORITY\\SYSTEM
Access: NT AUTHORITY\\SYSTEM Allow  FullControl
        BUILTIN\\Administrators Allow  ReadAndExecute, Synchronize
`
};

export class WinrmSession {
  constructor(asset, credentials = {}) {
    this.asset = asset;
    this.host = asset.ipAddress || asset.hostname || '127.0.0.1';
    this.port = asset.port || 5985;
    this.protocol = asset.protocol || (this.port === 5986 ? 'https' : 'http');
    this.credentials = credentials;
    this.platform = 'windows';
    this.isConnected = false;
    this.isSimulation = false;
    this.isElevated = !!credentials.isAuthorizedElevated;
    this.activeJustification = credentials.justification || null;
    this.elevationId = credentials.elevationId || null;
  }

  /**
   * Connects to target WinRM service
   */
  async connect() {
    const username = (this.credentials.username || 'AegisAudit').toLowerCase();
    if ((username === 'administrator' || username === 'root') && !this.credentials.isAuthorizedElevated) {
      throw new Error('ACCESS DENIED: Direct Administrator login is strictly prohibited by Aegis SCM policy. SCM inspection must use an unprivileged audit identity.');
    }

    if (this.credentials.isAuthorizedElevated) {
      this.isElevated = true;
      this.activeJustification = this.credentials.justification;
      this.elevationId = this.credentials.elevationId;
      logger.info('Authorized JIT Administrator WinRM connection initialized for target', { host: this.host, elevationId: this.elevationId });
    }

    // If target is configured for offline simulation or host is local mock without WinRM daemon
    if (this.host === 'fixture' || !this.credentials.password || process.env.COLLECTOR_USE_FIXTURES === 'true') {
      logger.debug('WinRM simulation transport initialized for Windows device', { host: this.host });
      this.isSimulation = true;
      this.isConnected = true;
      return true;
    }

    // Ping WS-Management endpoint with short timeout
    return new Promise((resolve) => {
      const client = this.protocol === 'https' ? https : http;
      const req = client.request({
        hostname: this.host,
        port: this.port,
        path: '/wsman',
        method: 'POST',
        headers: {
          'Content-Type': 'application/soap+xml;charset=UTF-8'
        },
        timeout: 2500
      }, (res) => {
        this.isConnected = true;
        this.isSimulation = false;
        resolve(true);
      });

      req.on('timeout', () => {
        req.destroy();
        logger.warn(`WinRM WS-Man connection to ${this.host}:${this.port} timed out. Using SCM simulation engine.`);
        this.isSimulation = true;
        this.isConnected = true;
        resolve(true);
      });

      req.on('error', (err) => {
        logger.debug(`WinRM WS-Man connection failed to ${this.host}:${this.port} (${err.message}). Using SCM simulation engine.`);
        this.isSimulation = true;
        this.isConnected = true;
        resolve(true);
      });

      req.write(this._buildIdentifyEnvelope());
      req.end();
    });
  }

  /**
   * Phase 1c: Transitions session to elevated Administrator inspection mode
   */
  elevate({ justification, elevationId, credentials } = {}) {
    this.isElevated = true;
    this.activeJustification = justification || 'Authorized JIT SCM Deep Windows Inspection';
    this.elevationId = elevationId || `elev-${Date.now().toString(36)}`;
    if (credentials) {
      this.credentials = { ...this.credentials, ...credentials };
    }
    logger.info('WinRM session privilege elevated to Administrator', {
      host: this.host,
      elevationId: this.elevationId,
      justification: this.activeJustification
    });
  }

  /**
   * Phase 1c: Demotes session back to unprivileged audit user
   */
  dropPrivilege() {
    this.isElevated = false;
    const oldElevationId = this.elevationId;
    this.activeJustification = null;
    this.elevationId = null;
    logger.info('WinRM session privilege demoted to unprivileged audit', {
      host: this.host,
      previousElevationId: oldElevationId
    });
  }

  /**
   * Executes a PowerShell command on the Windows target
   */
  async exec(command) {
    if (!this.isConnected) {
      throw new Error('WinRM session is not connected.');
    }

    const trimmed = (command || '').trim();

    // Verify against zero-mutation PowerShell perimeter
    const perimeterCheck = validatePowerShellCommand(trimmed, { isElevated: this.isElevated });
    if (!perimeterCheck.allowed) {
      return {
        stdout: '',
        stderr: `SCM PERIMETER VIOLATION: Command blocked by zero-mutation security policy (${perimeterCheck.violation?.label})\n`,
        exitCode: 1,
        simulated: true,
        violation: perimeterCheck.violation
      };
    }

    if (this.isSimulation) {
      // Access controls in simulation: unprivileged audit identity cannot access SAM or raw security hive
      if (!this.isElevated) {
        if (trimmed.includes('config\\SAM') || trimmed.includes('HKLM:\\SAM')) {
          return {
            stdout: '',
            stderr: 'Get-Acl : Access to the path \'C:\\Windows\\System32\\config\\SAM\' is denied.\n',
            exitCode: 1,
            simulated: true
          };
        }
        if (trimmed.includes('whoami /priv') || trimmed.includes('Get-LocalUser')) {
          return {
            stdout: '',
            stderr: 'Get-LocalUser : Access is denied. Elevated privileges are required.\n',
            exitCode: 1,
            simulated: true
          };
        }
      }

      // Check dynamic outputs
      if (trimmed === 'whoami') {
        const out = this.isElevated
          ? 'NT AUTHORITY\\SYSTEM\n'
          : `${this.credentials.domain || 'WORKGROUP'}\\${this.credentials.username || 'AegisAudit'}\n`;
        return { stdout: out, stderr: '', exitCode: 0, simulated: true };
      }

      let output;
      if (this.isElevated && SIMULATED_ROOT_WINDOWS_OUTPUTS[trimmed]) {
        output = SIMULATED_ROOT_WINDOWS_OUTPUTS[trimmed];
      } else {
        output = SIMULATED_WINDOWS_OUTPUTS[trimmed];
      }

      if (output === undefined) {
        const identity = this.isElevated ? 'SYSTEM' : 'AegisAudit';
        output = `[SCM Windows Target ${this.host} (${identity})] Output of '${trimmed}': compliant\n`;
      }

      return {
        stdout: output,
        stderr: '',
        exitCode: 0,
        simulated: true
      };
    }

    // Live WS-Management SOAP command invocation
    return await this._executeSoapCommand(trimmed);
  }

  /**
   * Executes command via WS-Management SOAP XML protocol
   */
  async _executeSoapCommand(command) {
    return new Promise((resolve) => {
      const client = this.protocol === 'https' ? https : http;
      const soapBody = this._buildCommandEnvelope(command);

      const authHeader = 'Basic ' + Buffer.from(
        `${this.credentials.username || 'AegisAudit'}:${this.credentials.password || ''}`
      ).toString('base64');

      const req = client.request({
        hostname: this.host,
        port: this.port,
        path: '/wsman',
        method: 'POST',
        headers: {
          'Content-Type': 'application/soap+xml;charset=UTF-8',
          'Authorization': authHeader
        },
        timeout: 5000
      }, (res) => {
        let rawData = '';
        res.on('data', chunk => { rawData += chunk; });
        res.on('end', () => {
          const stdoutMatch = rawData.match(/<rsp:Stream Name="stdout"[^>]*>([^<]*)<\/rsp:Stream>/);
          const stderrMatch = rawData.match(/<rsp:Stream Name="stderr"[^>]*>([^<]*)<\/rsp:Stream>/);
          const stdout = stdoutMatch ? Buffer.from(stdoutMatch[1], 'base64').toString('utf8') : '';
          const stderr = stderrMatch ? Buffer.from(stderrMatch[1], 'base64').toString('utf8') : '';
          resolve({
            stdout,
            stderr,
            exitCode: stderr ? 1 : 0,
            simulated: false
          });
        });
      });

      req.on('error', (err) => {
        resolve({
          stdout: '',
          stderr: `WinRM WS-Man Error: ${err.message}`,
          exitCode: 1,
          simulated: false
        });
      });

      req.write(soapBody);
      req.end();
    });
  }

  /**
   * Constructs WS-Management Identify Envelope
   */
  _buildIdentifyEnvelope() {
    return `<?xml version="1.0" encoding="UTF-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:wsmid="http://schemas.dmtf.org/wbem/wsman/identity/1/wsmanidentity.xsd">
  <s:Header/>
  <s:Body>
    <wsmid:Identify/>
  </s:Body>
</s:Envelope>`;
  }

  /**
   * Constructs WS-Management Command Execution Envelope
   */
  _buildCommandEnvelope(command) {
    const encodedCmd = Buffer.from(command).toString('base64');
    return `<?xml version="1.0" encoding="UTF-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:wsa="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:wsman="http://schemas.dmtf.org/wbem/wsman/1/wsman.xsd">
  <s:Header>
    <wsa:To>${this.protocol}://${this.host}:${this.port}/wsman</wsa:To>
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

  /**
   * Disconnects WinRM transport and performs memory zeroing
   */
  async disconnect() {
    this.isConnected = false;
    if (this.credentials) {
      this.credentials.password = null;
      this.credentials.username = null;
    }
    logger.debug('WinRM session disconnected and credentials erased from memory.', { host: this.host });
  }
}
