-- 0004_seed_benchmark_libraries.sql
-- Seeds industry baselines (CIS Linux, Windows, PostgreSQL) and 26 regulatory crosswalks

DO $$
DECLARE
    v_linux_policy_id UUID;
    v_linux_version_id UUID;
    v_win_policy_id UUID;
    v_win_version_id UUID;
    v_pg_policy_id UUID;
    v_pg_version_id UUID;

    -- Control IDs
    c_ssh_root UUID;
    c_ssh_proto UUID;
    c_pw_len UUID;
    c_firewall UUID;
    c_sysctl UUID;
    c_audit UUID;
    c_win_smb UUID;
    c_win_uac UUID;
    c_win_audit UUID;
    c_pg_ssl UUID;
    c_pg_log UUID;
BEGIN
    -- 1. CIS Linux Server Benchmark
    INSERT INTO policies (name, code, description, target_platform)
    VALUES ('CIS Linux Server Benchmark', 'cis-linux-v1', 'Authoritative CIS baseline for Linux Server environments.', 'linux')
    ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
    RETURNING id INTO v_linux_policy_id;

    INSERT INTO policy_versions (policy_id, version, status, description, published_at)
    VALUES (v_linux_policy_id, 'v1.0.0', 'published', 'Official published baseline release v1.0.0', NOW())
    ON CONFLICT (policy_id, version) DO UPDATE SET status = EXCLUDED.status
    RETURNING id INTO v_linux_version_id;

    -- 2. CIS Windows Server Benchmark
    INSERT INTO policies (name, code, description, target_platform)
    VALUES ('CIS Windows Server 2022 Benchmark', 'cis-win2022-v1', 'Authoritative CIS baseline for Windows Server 2022.', 'windows')
    ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
    RETURNING id INTO v_win_policy_id;

    INSERT INTO policy_versions (policy_id, version, status, description, published_at)
    VALUES (v_win_policy_id, 'v1.0.0', 'published', 'Official published Windows baseline v1.0.0', NOW())
    ON CONFLICT (policy_id, version) DO UPDATE SET status = EXCLUDED.status
    RETURNING id INTO v_win_version_id;

    -- 3. CIS PostgreSQL Benchmark
    INSERT INTO policies (name, code, description, target_platform)
    VALUES ('CIS PostgreSQL 16 Benchmark', 'cis-pg16-v1', 'Authoritative CIS baseline for PostgreSQL 16 database hardening.', 'database')
    ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
    RETURNING id INTO v_pg_policy_id;

    INSERT INTO policy_versions (policy_id, version, status, description, published_at)
    VALUES (v_pg_policy_id, 'v1.0.0', 'published', 'Official published PostgreSQL baseline v1.0.0', NOW())
    ON CONFLICT (policy_id, version) DO UPDATE SET status = EXCLUDED.status
    RETURNING id INTO v_pg_version_id;

    -- Linux Controls
    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, remediation_type)
    VALUES (
        v_linux_version_id,
        'CIS-LNX-SSH-01',
        'SSH Disable Root Login',
        'Ensure SSH PermitRootLogin is set to no to prevent direct unauthorized root access.',
        'critical',
        'linux',
        'grep -i "^PermitRootLogin" /etc/ssh/sshd_config | awk "{print \$2}"',
        'equals',
        '{"PermitRootLogin": "no"}'::jsonb,
        'sed -i "s/^PermitRootLogin.*/PermitRootLogin no/" /etc/ssh/sshd_config && systemctl reload sshd',
        'shell'
    ) ON CONFLICT (policy_version_id, control_code) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO c_ssh_root;

    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, remediation_type)
    VALUES (
        v_linux_version_id,
        'CIS-LNX-SSH-02',
        'SSH Protocol 2 Enforcement',
        'Ensure SSH protocol is strictly configured to Protocol 2.',
        'high',
        'linux',
        'grep -i "^Protocol" /etc/ssh/sshd_config | awk "{print \$2}"',
        'equals',
        '{"Protocol": "2"}'::jsonb,
        'echo "Protocol 2" >> /etc/ssh/sshd_config && systemctl reload sshd',
        'shell'
    ) ON CONFLICT (policy_version_id, control_code) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO c_ssh_proto;

    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, remediation_type)
    VALUES (
        v_linux_version_id,
        'CIS-LNX-PW-01',
        'Password Minimum Length',
        'Ensure password minimum length is at least 14 characters.',
        'medium',
        'linux',
        'grep -i "^PASS_MIN_LEN" /etc/login.defs | awk "{print \$2}"',
        'numeric_gte',
        '{"PASS_MIN_LEN": 14}'::jsonb,
        'sed -i "s/^PASS_MIN_LEN.*/PASS_MIN_LEN 14/" /etc/login.defs',
        'shell'
    ) ON CONFLICT (policy_version_id, control_code) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO c_pw_len;

    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, remediation_type)
    VALUES (
        v_linux_version_id,
        'CIS-LNX-FIREWALL-01',
        'Host Firewall Active Status',
        'Ensure host firewall (ufw or firewalld) is active and running.',
        'high',
        'linux',
        'systemctl is-active ufw 2>/dev/null || systemctl is-active firewalld',
        'equals',
        '{"status": "active"}'::jsonb,
        'systemctl enable --now ufw',
        'shell'
    ) ON CONFLICT (policy_version_id, control_code) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO c_firewall;

    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, remediation_type)
    VALUES (
        v_linux_version_id,
        'CIS-LNX-SYSCTL-01',
        'Disable IP Forwarding',
        'Ensure net.ipv4.ip_forward is disabled to prevent rogue routing.',
        'medium',
        'linux',
        'sysctl net.ipv4.ip_forward | awk "{print \$3}"',
        'equals',
        '{"net.ipv4.ip_forward": 0}'::jsonb,
        'sysctl -w net.ipv4.ip_forward=0 && echo "net.ipv4.ip_forward = 0" >> /etc/sysctl.d/99-cis.conf',
        'shell'
    ) ON CONFLICT (policy_version_id, control_code) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO c_sysctl;

    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, remediation_type)
    VALUES (
        v_linux_version_id,
        'CIS-LNX-AUDIT-01',
        'Auditd Service Enabled',
        'Ensure auditd service is active and enabled for system audit records.',
        'high',
        'linux',
        'systemctl is-active auditd',
        'equals',
        '{"status": "active"}'::jsonb,
        'systemctl enable --now auditd',
        'shell'
    ) ON CONFLICT (policy_version_id, control_code) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO c_audit;

    -- Windows Controls
    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, remediation_type)
    VALUES (
        v_win_version_id,
        'CIS-WIN-SMB-01',
        'Disable SMBv1 Protocol',
        'Ensure legacy and vulnerable SMBv1 protocol is completely disabled.',
        'critical',
        'windows',
        'Get-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\LanmanServer\Parameters" -Name SMB1 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty SMB1',
        'equals',
        '{"SMB1": 0}'::jsonb,
        'Set-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\LanmanServer\Parameters" -Name SMB1 -Type DWord -Value 0 -Force',
        'powershell'
    ) ON CONFLICT (policy_version_id, control_code) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO c_win_smb;

    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, remediation_type)
    VALUES (
        v_win_version_id,
        'CIS-WIN-UAC-01',
        'Admin Approval Mode for Built-in Admin',
        'Ensure User Account Control Admin Approval Mode is enabled.',
        'high',
        'windows',
        'Get-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System" -Name FilterAdministratorToken -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FilterAdministratorToken',
        'equals',
        '{"FilterAdministratorToken": 1}'::jsonb,
        'Set-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System" -Name FilterAdministratorToken -Type DWord -Value 1 -Force',
        'powershell'
    ) ON CONFLICT (policy_version_id, control_code) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO c_win_uac;

    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, remediation_type)
    VALUES (
        v_win_version_id,
        'CIS-WIN-AUDIT-01',
        'Audit Account Logon Failures',
        'Ensure Audit Account Logon is configured for Failure recording.',
        'medium',
        'windows',
        'auditpol /get /subcategory:"Credential Validation"',
        'contains',
        '{"AuditAccountLogon": "Failure"}'::jsonb,
        'auditpol /set /subcategory:"Credential Validation" /failure:enable',
        'powershell'
    ) ON CONFLICT (policy_version_id, control_code) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO c_win_audit;

    -- PostgreSQL Controls
    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, remediation_type)
    VALUES (
        v_pg_version_id,
        'CIS-PG-SSL-01',
        'Ensure SSL is Enabled for Connections',
        'Ensure PostgreSQL server enforces encrypted connections with SSL enabled.',
        'critical',
        'database',
        'SHOW ssl;',
        'equals',
        '{"ssl": "on"}'::jsonb,
        'ALTER SYSTEM SET ssl = "on"; SELECT pg_reload_conf();',
        'shell'
    ) ON CONFLICT (policy_version_id, control_code) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO c_pg_ssl;

    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, remediation_type)
    VALUES (
        v_pg_version_id,
        'CIS-PG-LOG-01',
        'Log Connections and Disconnections',
        'Ensure all successful and failed database connections are logged.',
        'medium',
        'database',
        'SHOW log_connections;',
        'equals',
        '{"log_connections": "on"}'::jsonb,
        'ALTER SYSTEM SET log_connections = "on"; SELECT pg_reload_conf();',
        'shell'
    ) ON CONFLICT (policy_version_id, control_code) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO c_pg_log;

    -- 26 Multi-Framework Crosswalk Mappings (CIS Controls v8, NIST SP 800-53 Rev 5, PCI-DSS 4.0, ISO/IEC 27001:2022)
    -- Control: CIS-LNX-SSH-01 (SSH Disable Root Login)
    INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
    VALUES
        (c_ssh_root, 'CIS', 'v8', '5.2.8', 'direct'),
        (c_ssh_root, 'NIST', 'SP 800-53 Rev 5', 'AC-6(2)', 'direct'),
        (c_ssh_root, 'PCI-DSS', '4.0', '8.3.1', 'direct'),
        (c_ssh_root, 'ISO-27001', '2022', 'A.9.4.2', 'direct')
    ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;

    -- Control: CIS-LNX-SSH-02 (SSH Protocol 2)
    INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
    VALUES
        (c_ssh_proto, 'CIS', 'v8', '5.2.1', 'direct'),
        (c_ssh_proto, 'NIST', 'SP 800-53 Rev 5', 'SC-8', 'direct'),
        (c_ssh_proto, 'PCI-DSS', '4.0', '4.1.2', 'direct'),
        (c_ssh_proto, 'ISO-27001', '2022', 'A.13.1.1', 'direct')
    ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;

    -- Control: CIS-LNX-PW-01 (Password Min Length)
    INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
    VALUES
        (c_pw_len, 'CIS', 'v8', '5.2.15', 'direct'),
        (c_pw_len, 'NIST', 'SP 800-53 Rev 5', 'IA-5(1)', 'direct'),
        (c_pw_len, 'PCI-DSS', '4.0', '8.3.6', 'direct')
    ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;

    -- Control: CIS-LNX-FIREWALL-01 (Host Firewall)
    INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
    VALUES
        (c_firewall, 'CIS', 'v8', '4.4', 'direct'),
        (c_firewall, 'NIST', 'SP 800-53 Rev 5', 'SC-7', 'direct'),
        (c_firewall, 'PCI-DSS', '4.0', '1.2.1', 'direct')
    ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;

    -- Control: CIS-LNX-SYSCTL-01 (Disable IP Forwarding)
    INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
    VALUES
        (c_sysctl, 'CIS', 'v8', '3.5.1', 'direct'),
        (c_sysctl, 'NIST', 'SP 800-53 Rev 5', 'CM-7', 'partial')
    ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;

    -- Control: CIS-LNX-AUDIT-01 (Auditd Service)
    INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
    VALUES
        (c_audit, 'CIS', 'v8', '8.2', 'direct'),
        (c_audit, 'NIST', 'SP 800-53 Rev 5', 'AU-2', 'direct'),
        (c_audit, 'PCI-DSS', '4.0', '10.2.1', 'direct'),
        (c_audit, 'ISO-27001', '2022', 'A.12.4.1', 'direct')
    ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;

    -- Control: CIS-WIN-SMB-01 (Disable SMBv1)
    INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
    VALUES
        (c_win_smb, 'CIS', 'v8', '2.3.11', 'direct'),
        (c_win_smb, 'NIST', 'SP 800-53 Rev 5', 'CM-7(1)', 'direct'),
        (c_win_smb, 'PCI-DSS', '4.0', '2.2.4', 'direct')
    ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;

    -- Control: CIS-WIN-UAC-01 (UAC Admin Mode)
    INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
    VALUES
        (c_win_uac, 'CIS', 'v8', '5.4', 'direct'),
        (c_win_uac, 'NIST', 'SP 800-53 Rev 5', 'AC-2(2)', 'direct')
    ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;

    -- Control: CIS-PG-SSL-01 (Postgres SSL)
    INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
    VALUES
        (c_pg_ssl, 'CIS', 'v8', '3.1', 'direct'),
        (c_pg_ssl, 'NIST', 'SP 800-53 Rev 5', 'SC-8(1)', 'direct'),
        (c_pg_ssl, 'PCI-DSS', '4.0', '4.1.1', 'direct'),
        (c_pg_ssl, 'ISO-27001', '2022', 'A.10.1.1', 'direct')
    ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;

END $$;
