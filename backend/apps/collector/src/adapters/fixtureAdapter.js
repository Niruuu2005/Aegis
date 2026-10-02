export class FixtureAdapter {
  static async execute(control, target) {
    const code = control.controlCode || control.control_code || control.controlId;

    const fixtureMap = {
      'CIS-LNX-SSH-01': { output: 'PermitRootLogin no\n', exitCode: 0 },
      'CIS-LNX-SSH-02': { output: 'Protocol 2\n', exitCode: 0 },
      'CIS-LNX-PW-01': { output: '14\n', exitCode: 0 },
      'CIS-LNX-FIREWALL-01': { output: 'active\n', exitCode: 0 },
      'CIS-LNX-SYSCTL-01': { output: '0\n', exitCode: 0 },
      'CIS-LNX-AUDIT-01': { output: 'active\n', exitCode: 0 },
      'CIS-WIN-SMB-01': { output: '0\n', exitCode: 0 },
      'CIS-WIN-UAC-01': { output: '1\n', exitCode: 0 },
      'CIS-WIN-AUDIT-01': { output: 'AuditAccountLogon Failure\n', exitCode: 0 },
      'CIS-PG-SSL-01': { output: 'on\n', exitCode: 0 },
      'CIS-PG-LOG-01': { output: 'on\n', exitCode: 0 }
    };

    if (code && fixtureMap[code]) {
      return {
        status: 'SUCCESS',
        ...fixtureMap[code]
      };
    }

    // Default mock execution
    return {
      status: 'SUCCESS',
      output: 'compliant\n',
      exitCode: 0
    };
  }
}
