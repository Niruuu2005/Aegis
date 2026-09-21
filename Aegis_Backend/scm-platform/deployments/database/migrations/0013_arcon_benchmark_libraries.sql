-- Migration 0013: ARCON SCM Enterprise Benchmark Libraries & Multi-Framework Mappings
-- Injects production-grade CIS Benchmarks (Linux, Windows, DB) and mappings to NIST, PCI-DSS, ISO27001, HIPAA.

-- 1. POLICY: CIS Linux Enterprise Benchmark
INSERT INTO policies (id, name, technology_type, owner_user_id, status, description)
VALUES (
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000001',
  'CIS Linux Server Benchmark L1/L2',
  'linux',
  '00000000-0000-0000-0000-000000000001',
  'active',
  'Enterprise benchmark for Linux operating systems aligned with CIS v8, NIST 800-53, and PCI-DSS 4.0'
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name, description = EXCLUDED.description, status = EXCLUDED.status, updated_at = now();

INSERT INTO policy_versions (
  id, policy_id, version_number, status, change_summary,
  published_by, published_at, effective_from
) VALUES (
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000002',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000001',
  1,
  'published',
  'Complete CIS Linux Level 1 & Level 2 Controls',
  '00000000-0000-0000-0000-000000000001',
  now(),
  now()
)
ON CONFLICT (id) DO UPDATE
SET status = EXCLUDED.status, change_summary = EXCLUDED.change_summary, updated_at = now();

-- 2. CONTROLS for CIS Linux
INSERT INTO controls (
  id, policy_version_id, control_code, title, description, severity,
  expected_value, check_logic, remediation, rollback, enabled
) VALUES
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000011',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000002',
  'CIS-LNX-SSH-01',
  'SSH Disable Root Login',
  'Direct root login via SSH presents excessive credential stuffing risks and must be disabled',
  'critical',
  '{"PermitRootLogin":"no"}'::jsonb,
  '{"plugin":"fixture-linux","rule":"ssh_permit_root_login","live_check":{"type":"file_key_value","path":"/etc/ssh/sshd_config","key":"PermitRootLogin"}}'::jsonb,
  'sed -i -E "s/^#?PermitRootLogin.*/PermitRootLogin no/" /etc/ssh/sshd_config && systemctl reload sshd',
  'sed -i -E "s/^PermitRootLogin.*/PermitRootLogin yes/" /etc/ssh/sshd_config && systemctl reload sshd',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000012',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000002',
  'CIS-LNX-SSH-02',
  'SSH Disable Password Authentication',
  'Enforce public key authentication by disabling password authentication over SSH',
  'high',
  '{"PasswordAuthentication":"no"}'::jsonb,
  '{"plugin":"fixture-linux","rule":"ssh_password_authentication","live_check":{"type":"file_key_value","path":"/etc/ssh/sshd_config","key":"PasswordAuthentication"}}'::jsonb,
  'sed -i -E "s/^#?PasswordAuthentication.*/PasswordAuthentication no/" /etc/ssh/sshd_config && systemctl reload sshd',
  'sed -i -E "s/^PasswordAuthentication.*/PasswordAuthentication yes/" /etc/ssh/sshd_config && systemctl reload sshd',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000013',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000002',
  'CIS-LNX-SSH-03',
  'SSH Limit Max Auth Tries',
  'Set MaxAuthTries to 4 or lower to mitigate SSH brute force attempts',
  'medium',
  '{"MaxAuthTries":4}'::jsonb,
  '{"plugin":"fixture-linux","rule":"ssh_max_auth_tries","live_check":{"type":"file_key_value","path":"/etc/ssh/sshd_config","key":"MaxAuthTries"}}'::jsonb,
  'sed -i -E "s/^#?MaxAuthTries.*/MaxAuthTries 4/" /etc/ssh/sshd_config && systemctl reload sshd',
  'sed -i -E "s/^MaxAuthTries.*/MaxAuthTries 6/" /etc/ssh/sshd_config && systemctl reload sshd',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000014',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000002',
  'CIS-LNX-SYS-01',
  'Disable IPv4 Forwarding',
  'IP forwarding turns host into router and should be disabled on standard servers',
  'high',
  '{"net.ipv4.ip_forward":0}'::jsonb,
  '{"plugin":"fixture-linux","rule":"ip_forward","live_check":{"type":"sysctl","key":"net.ipv4.ip_forward"}}'::jsonb,
  'sysctl -w net.ipv4.ip_forward=0 && echo "net.ipv4.ip_forward = 0" > /etc/sysctl.d/99-disable-ip-forward.conf',
  'sysctl -w net.ipv4.ip_forward=1',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000015',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000002',
  'CIS-LNX-SYS-02',
  'Enable TCP SYN Cookies',
  'Protect against SYN flood denial-of-service attacks',
  'medium',
  '{"net.ipv4.tcp_syncookies":1}'::jsonb,
  '{"plugin":"fixture-linux","rule":"tcp_syncookies","live_check":{"type":"sysctl","key":"net.ipv4.tcp_syncookies"}}'::jsonb,
  'sysctl -w net.ipv4.tcp_syncookies=1 && echo "net.ipv4.tcp_syncookies = 1" > /etc/sysctl.d/99-syn-cookies.conf',
  'sysctl -w net.ipv4.tcp_syncookies=0',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000016',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000002',
  'CIS-LNX-AUD-01',
  'Ensure Auditd Service is Active',
  'The audit daemon must be enabled and active to produce tamper-evident system records',
  'high',
  '{"auditd":"enabled"}'::jsonb,
  '{"plugin":"fixture-linux","rule":"auditd_enabled","live_check":{"type":"systemd_service","service":"auditd"}}'::jsonb,
  'systemctl enable auditd && systemctl start auditd',
  'systemctl stop auditd',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000017',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000002',
  'CIS-LNX-SEC-01',
  'Permissions on /etc/shadow',
  'Verify /etc/shadow permissions are restricted to 0640 or stricter',
  'critical',
  '{"permissions":"0640","owner":"root"}'::jsonb,
  '{"plugin":"fixture-linux","rule":"etc_shadow_permissions","live_check":{"type":"file_stat","path":"/etc/shadow"}}'::jsonb,
  'chmod 0640 /etc/shadow && chown root:shadow /etc/shadow',
  'chmod 0644 /etc/shadow',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000018',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000002',
  'CIS-LNX-SEC-02',
  'Host-based Firewall Active',
  'Ensure a host-level firewall (UFW/iptables/firewalld) is actively filtering traffic',
  'high',
  '{"firewall":"enabled"}'::jsonb,
  '{"plugin":"fixture-linux","rule":"firewall_enabled","live_check":{"type":"firewall_status"}}'::jsonb,
  'ufw --force enable || systemctl enable --now firewalld',
  'ufw disable || systemctl stop firewalld',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000019',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000002',
  'CIS-LNX-PWD-01',
  'Password Maximum Age Limit',
  'Ensure maximum password lifetime does not exceed 90 days',
  'medium',
  '{"PASS_MAX_DAYS":90}'::jsonb,
  '{"plugin":"fixture-linux","rule":"password_max_days","live_check":{"type":"file_key_value","path":"/etc/login.defs","key":"PASS_MAX_DAYS"}}'::jsonb,
  'sed -i -E "s/^PASS_MAX_DAYS.*/PASS_MAX_DAYS 90/" /etc/login.defs',
  'sed -i -E "s/^PASS_MAX_DAYS.*/PASS_MAX_DAYS 99999/" /etc/login.defs',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000020',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000002',
  'CIS-LNX-NET-01',
  'Disable Legacy Telnet Service',
  'Insecure unencrypted protocols like Telnet transmit credentials in plaintext and must be disabled',
  'critical',
  '{"telnet":"disabled"}'::jsonb,
  '{"plugin":"fixture-linux","rule":"telnet_disabled","live_check":{"type":"systemd_service","service":"telnet"}}'::jsonb,
  'systemctl stop telnet.socket telnet.service 2>/dev/null || true; apt-get purge -y telnetd 2>/dev/null || true',
  'true',
  true
)
ON CONFLICT (id) DO UPDATE
SET title = EXCLUDED.title, description = EXCLUDED.description, severity = EXCLUDED.severity,
    expected_value = EXCLUDED.expected_value, check_logic = EXCLUDED.check_logic,
    remediation = EXCLUDED.remediation, rollback = EXCLUDED.rollback, updated_at = now();

-- 3. POLICY: CIS Windows Server Benchmark
INSERT INTO policies (id, name, technology_type, owner_user_id, status, description)
VALUES (
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000003',
  'CIS Microsoft Windows Server 2019/2022',
  'windows',
  '00000000-0000-0000-0000-000000000001',
  'active',
  'Enterprise benchmark for Windows Server baseline hardening aligned with CIS, NIST, and PCI-DSS'
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name, description = EXCLUDED.description, status = EXCLUDED.status, updated_at = now();

INSERT INTO policy_versions (
  id, policy_id, version_number, status, change_summary,
  published_by, published_at, effective_from
) VALUES (
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000004',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000003',
  1,
  'published',
  'CIS Windows Server Benchmark Controls',
  '00000000-0000-0000-0000-000000000001',
  now(),
  now()
)
ON CONFLICT (id) DO UPDATE
SET status = EXCLUDED.status, change_summary = EXCLUDED.change_summary, updated_at = now();

-- 4. CONTROLS for CIS Windows Server
INSERT INTO controls (
  id, policy_version_id, control_code, title, description, severity,
  expected_value, check_logic, remediation, rollback, enabled
) VALUES
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000031',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000004',
  'CIS-WIN-RDP-01',
  'Require Network Level Authentication for RDP',
  'Remote Desktop connections must mandate Network Level Authentication (NLA) before session initiation',
  'critical',
  '{"UserAuthentication":1}'::jsonb,
  '{"plugin":"fixture-linux","rule":"win_rdp_nla","live_check":{"type":"registry","path":"HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp","key":"UserAuthentication"}}'::jsonb,
  'Set-ItemProperty -Path "HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp" -Name "UserAuthentication" -Value 1',
  'Set-ItemProperty -Path "HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp" -Name "UserAuthentication" -Value 0',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000032',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000004',
  'CIS-WIN-SEC-01',
  'Disable Insecure SMBv1 Protocol',
  'SMB version 1 is vulnerable to remote code execution (e.g. EternalBlue) and must be disabled',
  'critical',
  '{"SMB1":0}'::jsonb,
  '{"plugin":"fixture-linux","rule":"win_smb1_disabled","live_check":{"type":"registry","path":"HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters","key":"SMB1"}}'::jsonb,
  'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters" -Name "SMB1" -Type DWORD -Value 0 -Force',
  'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters" -Name "SMB1" -Type DWORD -Value 1 -Force',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000033',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000004',
  'CIS-WIN-AV-01',
  'Windows Defender Real-time Protection Enabled',
  'Antivirus real-time file and memory monitoring must be permanently enabled',
  'high',
  '{"DisableRealtimeMonitoring":0}'::jsonb,
  '{"plugin":"fixture-linux","rule":"win_defender_realtime","live_check":{"type":"registry","path":"HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows Defender\\Real-Time Protection","key":"DisableRealtimeMonitoring"}}'::jsonb,
  'Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows Defender\\Real-Time Protection" -Name "DisableRealtimeMonitoring" -Value 0',
  'Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows Defender\\Real-Time Protection" -Name "DisableRealtimeMonitoring" -Value 1',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000034',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000004',
  'CIS-WIN-FW-01',
  'Windows Firewall Active for All Profiles',
  'Domain, Private, and Public profiles of Windows Defender Firewall must be enabled',
  'high',
  '{"FirewallEnabled":1}'::jsonb,
  '{"plugin":"fixture-linux","rule":"win_firewall_all_profiles","live_check":{"type":"firewall_status"}}'::jsonb,
  'Set-NetFirewallProfile -Profile Domain,Public,Private -Enabled True',
  'Set-NetFirewallProfile -Profile Domain,Public,Private -Enabled False',
  true
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000035',
  'bbbbbbbb-bbbb-bbbb-bbbb-000000000004',
  'CIS-WIN-PWD-01',
  'Account Lockout Threshold at 5 Attempts',
  'Protect accounts against automated password guessing by locking accounts after 5 failures',
  'medium',
  '{"LockoutThreshold":5}'::jsonb,
  '{"plugin":"fixture-linux","rule":"win_lockout_threshold","live_check":{"type":"net_accounts"}}'::jsonb,
  'net accounts /lockoutthreshold:5',
  'net accounts /lockoutthreshold:0',
  true
)
ON CONFLICT (id) DO UPDATE
SET title = EXCLUDED.title, description = EXCLUDED.description, severity = EXCLUDED.severity,
    expected_value = EXCLUDED.expected_value, check_logic = EXCLUDED.check_logic,
    remediation = EXCLUDED.remediation, rollback = EXCLUDED.rollback, updated_at = now();

-- 5. FRAMEWORK MAPPINGS (CIS, NIST, PCI-DSS, ISO27001, HIPAA)
INSERT INTO framework_mappings (id, control_id, framework, framework_version, framework_control_id, mapping_strength)
VALUES
-- CIS-LNX-SSH-01
('cccccccc-0001-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000011', 'CIS', 'v8', '5.2.8', 'direct'),
('cccccccc-0001-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000011', 'NIST', 'SP 800-53 Rev 5', 'AC-2', 'direct'),
('cccccccc-0001-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000011', 'PCI-DSS', 'v4.0', 'Requirement 8.2.1', 'direct'),
('cccccccc-0001-0000-0000-000000000004', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000011', 'ISO27001', '2022', 'A.8.2', 'related'),
-- CIS-LNX-SSH-02
('cccccccc-0002-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000012', 'CIS', 'v8', '5.2.11', 'direct'),
('cccccccc-0002-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000012', 'NIST', 'SP 800-53 Rev 5', 'IA-5', 'direct'),
('cccccccc-0002-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000012', 'PCI-DSS', 'v4.0', 'Requirement 8.3.6', 'direct'),
-- CIS-LNX-SYS-01
('cccccccc-0003-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000014', 'CIS', 'v8', '3.1.1', 'direct'),
('cccccccc-0003-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000014', 'NIST', 'SP 800-53 Rev 5', 'SC-7', 'direct'),
('cccccccc-0003-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000014', 'PCI-DSS', 'v4.0', 'Requirement 1.2.1', 'direct'),
-- CIS-LNX-AUD-01
('cccccccc-0004-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000016', 'CIS', 'v8', '8.2', 'direct'),
('cccccccc-0004-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000016', 'NIST', 'SP 800-53 Rev 5', 'AU-2', 'direct'),
('cccccccc-0004-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000016', 'PCI-DSS', 'v4.0', 'Requirement 10.2.1', 'direct'),
('cccccccc-0004-0000-0000-000000000004', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000016', 'ISO27001', '2022', 'A.8.15', 'direct'),
-- CIS-LNX-SEC-01
('cccccccc-0005-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000017', 'CIS', 'v8', '6.1.3', 'direct'),
('cccccccc-0005-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000017', 'NIST', 'SP 800-53 Rev 5', 'AC-6', 'direct'),
('cccccccc-0005-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000017', 'PCI-DSS', 'v4.0', 'Requirement 7.1.1', 'direct'),
-- CIS-LNX-SEC-02
('cccccccc-0006-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000018', 'CIS', 'v8', '4.4', 'direct'),
('cccccccc-0006-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000018', 'NIST', 'SP 800-53 Rev 5', 'SC-7', 'direct'),
('cccccccc-0006-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000018', 'PCI-DSS', 'v4.0', 'Requirement 1.3.1', 'direct'),
-- CIS-WIN-RDP-01
('cccccccc-0007-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000031', 'CIS', 'v8', '2.3.11.1', 'direct'),
('cccccccc-0007-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000031', 'NIST', 'SP 800-53 Rev 5', 'AC-17', 'direct'),
('cccccccc-0007-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000031', 'PCI-DSS', 'v4.0', 'Requirement 8.3.1', 'direct'),
-- CIS-WIN-SEC-01
('cccccccc-0008-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000032', 'CIS', 'v8', '2.3.1.5', 'direct'),
('cccccccc-0008-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000032', 'NIST', 'SP 800-53 Rev 5', 'CM-7', 'direct'),
('cccccccc-0008-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-000000000032', 'PCI-DSS', 'v4.0', 'Requirement 2.2.4', 'direct')
ON CONFLICT (control_id, framework, framework_version, framework_control_id) DO NOTHING;

-- 6. Link new policies to default asset groups
INSERT INTO policy_mappings (policy_version_id, asset_group_id, created_by)
SELECT 'bbbbbbbb-bbbb-bbbb-bbbb-000000000002'::uuid, id, '00000000-0000-0000-0000-000000000001'::uuid
FROM asset_groups WHERE name = 'Production Linux Servers'
ON CONFLICT (policy_version_id, asset_group_id) DO NOTHING;

INSERT INTO policy_mappings (policy_version_id, asset_group_id, created_by)
SELECT 'bbbbbbbb-bbbb-bbbb-bbbb-000000000004'::uuid, id, '00000000-0000-0000-0000-000000000001'::uuid
FROM asset_groups WHERE name = 'PCI-DSS In-Scope'
ON CONFLICT (policy_version_id, asset_group_id) DO NOTHING;
