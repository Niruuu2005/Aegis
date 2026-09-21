# Scanner & Automated Remediation Engine

AEGIS implements a modular scanning and push-remediation engine designed to mirror the enterprise capabilities of ARCON SCM.

---

## 1. Scanner Execution Pipeline

```
  +-------------------------------------------------------------+
  |                   Scan Job Dispatcher                       |
  |  - Pulls queued jobs from scan_jobs table                   |
  |  - Resolves target asset connection credentials             |
  +------------------------------+------------------------------+
                                 |
         +-----------------------+-----------------------+
         |                       |                       |
         v                       v                       v
+-----------------+     +-----------------+     +-----------------+
| SSH Transport   |     | WinRM Transport |     | Fixture Adapter |
| (Linux Hosts)   |     | (Windows Hosts) |     | (Airgap / CI)   |
+--------+--------+     +--------+--------+     +--------+--------+
         |                       |                       |
         +-----------------------+-----------------------+
                                 |
                                 v
  +-------------------------------------------------------------+
  |                  Rule Evaluation Engine                     |
  |  - CIS Benchmark Checks (SSH, shadow, firewall, auditd)     |
  |  - Compares raw collected state vs control expected_value   |
  |  - Cryptographic Evidence Hash (SHA-256)                    |
  +------------------------------+------------------------------+
                                 |
                                 v
  +-------------------------------------------------------------+
  |                      Finding Recorder                       |
  |  - Upserts finding into findings table                      |
  |  - Assigns severity, SLA due date, and owner                |
  |  - Updates asset drift status                               |
  +-------------------------------------------------------------+
```

---

## 2. Automated Push Remediation Engine

Unlike legacy SCM tools that only output static recommendation text, AEGIS features an active **Push Remediation Engine** implemented in `packages/scanner-plugins/remediation.js`.

### Supported Playbook Formats
1. **Ansible Playbook (`.yml`)**:
   - Industry-standard idempotent tasks (`ansible.builtin.shell`, `ansible.builtin.lineinfile`, `ansible.builtin.systemd`).
   - Contains pre-flight condition checks, task descriptions, and explicit rollback logic.
2. **POSIX Bash Script (`.sh`)**:
   - Production shell scripts with `set -euo pipefail` strict error handling.
3. **PowerShell Script (`.ps1`)**:
   - Structured Windows PowerShell cmdlets (`Set-ItemProperty`, `Restart-Service`).

### Dry-Run & Live Execution
- **Dry-Run Mode**: Evaluates fix prerequisites, verifies configuration syntax, and validates execution safety without modifying production parameters.
- **Live Push Execution**: Authenticates to the target endpoint, pushes the remediation playbook, verifies the return code, logs stdout/stderr into the audit log, and transitions the finding status to `fixed_pending_validation`.

---

## 3. CIS Benchmark Rule Matrix

The scanner engine comes out-of-the-box with complete CIS checks across Linux, Windows, and Database targets:

| Benchmark Code | Control Title | Severity | Check Type | Remediation Script Logic |
| :--- | :--- | :--- | :--- | :--- |
| `CIS-LNX-SSH-01` | SSH Disable Root Login | Critical | File regex (`/etc/ssh/sshd_config`) | `sed -i -E "s/^#?PermitRootLogin.*/PermitRootLogin no/" /etc/ssh/sshd_config && systemctl reload sshd` |
| `CIS-LNX-SSH-02` | SSH Disable Password Auth | High | File regex (`/etc/ssh/sshd_config`) | `sed -i -E "s/^#?PasswordAuthentication.*/PasswordAuthentication no/" /etc/ssh/sshd_config && systemctl reload sshd` |
| `CIS-LNX-SYS-01` | Disable IPv4 Forwarding | High | Sysctl key (`net.ipv4.ip_forward`) | `sysctl -w net.ipv4.ip_forward=0 && echo 'net.ipv4.ip_forward = 0' >> /etc/sysctl.d/99-cis.conf` |
| `CIS-LNX-AUD-01` | Ensure Auditd Service Active | High | Systemd status (`auditd`) | `systemctl enable auditd && systemctl start auditd` |
| `CIS-LNX-SEC-01` | Permissions on /etc/shadow | Critical | Stat permissions | `chmod 0640 /etc/shadow && chown root:shadow /etc/shadow` |
| `CIS-LNX-SEC-02` | Host-based Firewall Active | High | UFW / iptables | `ufw --force enable || systemctl enable --now firewalld` |
| `CIS-WIN-RDP-01` | Require NLA for RDP | Critical | Registry key (`UserAuthentication`) | `Set-ItemProperty -Path 'HKLM:\System\CurrentControlSet\Control\Terminal Server\WinStations\RDP-Tcp' -Name UserAuthentication -Value 1` |
| `CIS-WIN-SEC-01` | Disable SMBv1 Protocol | Critical | Windows feature / Registry | `Disable-WindowsOptionalFeature -Online -FeatureName SMB1Protocol -NoRestart` |
| `CIS-DB-SSL-01` | Require TLS for PostgreSQL | High | PostgreSQL config (`ssl = on`) | `ALTER SYSTEM SET ssl = 'on'; SELECT pg_reload_conf();` |
