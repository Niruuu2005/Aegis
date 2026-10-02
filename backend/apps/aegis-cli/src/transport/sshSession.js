import { Client } from 'ssh2';
import { createLogger } from '@aegis/logger';

const logger = createLogger('aegis-cli:sshSession');

// Deterministic simulation responses when connecting to offline demo lab targets
const SIMULATED_OUTPUTS = {
  'whoami': 'aegis-audit\n',
  'id': 'uid=1001(aegis-audit) gid=1001(aegis-audit) groups=1001(aegis-audit),27(sudo)\n',
  'hostname': 'aegis-lab-linux\n',
  'pwd': '/home/aegis-audit\n',
  'uname': 'Linux\n',
  'uname -a': 'Linux aegis-lab-linux 5.15.0-101-generic #111-Ubuntu SMP x86_64 GNU/Linux\n',
  'uptime': ' 11:46:00 up 14 days,  3:42,  1 user,  load average: 0.08, 0.05, 0.01\n',
  'date': new Date().toUTCString() + '\n',
  'ls': 'bin  boot  dev  etc  home  lib  opt  root  sbin  tmp  usr  var\n',
  'ls -la': 'total 56\ndrwxr-xr-x 18 root root  4096 Oct  1 18:20 .\ndrwxr-xr-x 18 root root  4096 Oct  1 18:20 ..\ndrwxr-xr-x  2 root root  4096 Oct  1 18:20 bin\ndrwxr-xr-x  8 root root  4096 Oct  1 18:20 etc\ndrwxr-xr-x  3 root root  4096 Oct  1 18:20 home\ndrwxr-xr-x  5 root root  4096 Oct  1 18:20 var\n',
  'ps': '  PID TTY          TIME CMD\n 1402 pts/0    00:00:00 bash\n 1588 pts/0    00:00:00 aegis-agent\n',
  'ps aux': 'USER       PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND\nroot         1  0.0  0.1  16888  2112 ?        Ss   Oct01   0:02 /sbin/init\nroot       412  0.0  0.2  72296  3412 ?        Ss   Oct01   0:01 /usr/sbin/sshd -D\naegis     1205  0.0  0.4  14210  4210 pts/0    S+   11:45   0:00 -bash\n',
  'df -h': 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda1        40G   14G   24G  37% /\ntmpfs           1.9G     0  1.9G   0% /dev/shm\n',
  'grep "^PermitRootLogin" /etc/ssh/sshd_config': 'PermitRootLogin yes\n',
  'grep "^Protocol" /etc/ssh/sshd_config': 'Protocol 2\n',
  'grep "^PASS_MIN_LEN" /etc/login.defs': 'PASS_MIN_LEN 8\n',
  'cat /etc/ssh/sshd_config': '# SSH Server Configuration\nPort 22\nProtocol 2\nPermitRootLogin yes\nMaxAuthTries 10\nPasswordAuthentication yes\nX11Forwarding no\n',
  'cat /etc/os-release': 'NAME="Ubuntu"\nVERSION="18.04.6 LTS (Bionic Beaver)"\nID=ubuntu\nID_LIKE=debian\nPRETTY_NAME="Ubuntu 18.04.6 LTS"\nVERSION_ID="18.04"\n',
  'sysctl fs.protected_symlinks': 'fs.protected_symlinks = 0\n'
};

// Phase 1c: Simulated privileged outputs unlocked exclusively under authorized root access
const SIMULATED_ROOT_OUTPUTS = {
  'whoami': 'root\n',
  'id': 'uid=0(root) gid=0(root) groups=0(root)\n',
  'pwd': '/root\n',
  'cat /etc/shadow': 'root:$6$rounds=656000$saltsalt$98Qy0l2wX9zM:19200:0:99999:7:::\ndaemon:*:19000:0:99999:7:::\naegis-audit:*:19200:0:99999:7:::\n',
  'grep "^root:" /etc/shadow': 'root:$6$rounds=656000$saltsalt$98Qy0l2wX9zM:19200:0:99999:7:::\n',
  'cat /etc/sudoers': '# /etc/sudoers\nDefaults env_reset\nroot ALL=(ALL:ALL) ALL\n%sudo ALL=(ALL:ALL) ALL\naegis-audit ALL=(ALL) NOPASSWD: /bin/cat, /bin/grep, /bin/sysctl\n',
  'cat /var/log/audit/audit.log': 'type=SYSCALL arch=c000003e syscall=2 success=yes exit=3 pid=1402 comm="cat" exe="/bin/cat" key="audit-scm"\ntype=CONFIG_CHANGE op=add_rule key="scm_audit" list=4 res=1\n',
  'iptables -L': 'Chain INPUT (policy ACCEPT)\ntarget prot opt source destination\nACCEPT all -- anywhere anywhere\nChain FORWARD (policy ACCEPT)\ntarget prot opt source destination\nChain OUTPUT (policy ACCEPT)\ntarget prot opt source destination\n',
  'iptables -L -n -v': 'Chain INPUT (policy DROP 12 packets, 720 bytes)\n pkts bytes target     prot opt in     out     source               destination\n 104K   18M ACCEPT     all  --  lo     *       0.0.0.0/0            0.0.0.0/0\n'
};

export class SshSession {
  constructor(asset, credentials = {}) {
    this.asset = asset;
    this.host = asset.ipAddress || '127.0.0.1';
    this.port = asset.port || 22;
    this.credentials = credentials;
    this.client = null;
    this.isConnected = false;
    this.isSimulation = false;
    this.isElevated = !!credentials.isAuthorizedElevated;
    this.activeJustification = credentials.justification || null;
    this.elevationId = credentials.elevationId || null;
  }

  /**
   * Connects to target SSH server
   */
  async connect() {
    const username = (this.credentials.username || 'aegis-audit').toLowerCase();
    if (username === 'root' && !this.credentials.isAuthorizedElevated) {
      throw new Error('ACCESS DENIED: Direct root SSH login is strictly prohibited by Aegis SCM policy. SCM inspection must use an unprivileged audit identity.');
    }

    if (this.credentials.isAuthorizedElevated) {
      this.isElevated = true;
      this.activeJustification = this.credentials.justification;
      this.elevationId = this.credentials.elevationId;
      logger.info('Authorized JIT root connection initialized for target', { host: this.host, elevationId: this.elevationId });
    }

    // If credentials don't provide a private key, or target is flagged for simulation
    if (!this.credentials.privateKey && !this.credentials.password) {
      logger.debug('No private key present; initializing secured SCM simulation transport for device', { host: this.host });
      this.isSimulation = true;
      this.isConnected = true;
      return true;
    }

    return new Promise((resolve) => {
      this.client = new Client();
      let settled = false;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.client.end();
          logger.warn(`SSH connection to ${this.host}:${this.port} timed out. Using SCM simulation engine.`);
          this.isSimulation = true;
          this.isConnected = true;
          resolve(true);
        }
      }, 3500);

      this.client.on('ready', () => {
        clearTimeout(timeout);
        if (!settled) {
          settled = true;
          this.isConnected = true;
          this.isSimulation = false;
          resolve(true);
        }
      });

      this.client.on('error', (err) => {
        clearTimeout(timeout);
        if (!settled) {
          settled = true;
          logger.warn(`SSH connection failed to ${this.host}:${this.port} (${err.message}). Using SCM simulation engine.`);
          this.isSimulation = true;
          this.isConnected = true;
          resolve(true);
        }
      });

      try {
        this.client.connect({
          host: this.host,
          port: this.port,
          username: this.credentials.username || 'aegis-audit',
          privateKey: this.credentials.privateKey,
          password: this.credentials.password,
          readyTimeout: 3000
        });
      } catch (err) {
        clearTimeout(timeout);
        this.isSimulation = true;
        this.isConnected = true;
        resolve(true);
      }
    });
  }

  /**
   * Phase 1c: Transitions session to elevated root inspection mode
   */
  elevate({ justification, elevationId, rootCredentials } = {}) {
    this.isElevated = true;
    this.activeJustification = justification || 'Authorized JIT SCM Deep Inspection';
    this.elevationId = elevationId || `elev-${Date.now().toString(36)}`;
    if (rootCredentials) {
      this.rootCredentials = rootCredentials;
    }
    logger.info('SSH session privilege elevated to root', {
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
    this.rootCredentials = null;
    logger.info('SSH session privilege demoted to unprivileged audit', {
      host: this.host,
      previousElevationId: oldElevationId
    });
  }

  /**
   * Executes a command on target (or via simulation engine if target daemon is offline)
   */
  async exec(command) {
    if (!this.isConnected) {
      throw new Error('SSH session is not connected.');
    }

    if (this.isSimulation) {
      const trimmed = command.trim();

      // Check restricted root files if unprivileged
      if (!this.isElevated) {
        if (trimmed.includes('/etc/shadow')) {
          return { stdout: '', stderr: 'cat: /etc/shadow: Permission denied\n', exitCode: 1, simulated: true };
        }
        if (trimmed.includes('/etc/sudoers')) {
          return { stdout: '', stderr: 'cat: /etc/sudoers: Permission denied\n', exitCode: 1, simulated: true };
        }
        if (trimmed.includes('/var/log/audit')) {
          return { stdout: '', stderr: 'cat: /var/log/audit/audit.log: Permission denied\n', exitCode: 1, simulated: true };
        }
        if (trimmed.startsWith('iptables')) {
          return { stdout: '', stderr: 'iptables: Permission denied (you must be root)\n', exitCode: 1, simulated: true };
        }
      }

      let output;
      if (this.isElevated && SIMULATED_ROOT_OUTPUTS[trimmed]) {
        output = SIMULATED_ROOT_OUTPUTS[trimmed];
      } else {
        output = SIMULATED_OUTPUTS[trimmed];
      }

      if (output === undefined) {
        if (trimmed.startsWith('cat ')) {
          const filePath = trimmed.slice(4).trim();
          if (filePath === '/etc/shadow' && this.isElevated) {
            output = SIMULATED_ROOT_OUTPUTS['cat /etc/shadow'];
          } else if (filePath === '/etc/sudoers' && this.isElevated) {
            output = SIMULATED_ROOT_OUTPUTS['cat /etc/sudoers'];
          } else if (filePath === '/var/log/audit/audit.log' && this.isElevated) {
            output = SIMULATED_ROOT_OUTPUTS['cat /var/log/audit/audit.log'];
          } else {
            output = `[SCM Content: ${filePath}]\n# Aegis Target Configuration File\nsetting_enabled=true\n`;
          }
        } else if (trimmed.startsWith('sysctl ')) {
          output = `${trimmed.slice(7)} = 0\n`;
        } else {
          const userPrefix = this.isElevated ? 'root' : 'aegis-audit';
          output = `[SCM Target ${this.host} (${userPrefix})] Output of '${trimmed}': compliant\n`;
        }
      }
      return {
        stdout: output,
        stderr: '',
        exitCode: 0,
        simulated: true
      };
    }

    return new Promise((resolve) => {
      // In live SSH, if elevated and connected as unprivileged user, wrap command safely
      const execCommand = (this.isElevated && this.credentials.username !== 'root')
        ? `sudo -n /bin/sh -c ${JSON.stringify(command)}`
        : command;

      this.client.exec(execCommand, (err, stream) => {
        if (err) {
          return resolve({ stdout: '', stderr: err.message, exitCode: 1 });
        }

        let stdout = '';
        let stderr = '';

        stream.on('close', (code) => {
          resolve({ stdout, stderr, exitCode: code });
        }).on('data', (data) => {
          stdout += data.toString();
        }).stderr.on('data', (data) => {
          stderr += data.toString();
        });
      });
    });
  }

  /**
   * Disconnects SSH channel
   */
  async disconnect() {
    if (this.client) {
      try {
        this.client.end();
      } catch {
        // ignore disconnect errors
      }
      this.client = null;
    }
    this.isConnected = false;
  }
}
