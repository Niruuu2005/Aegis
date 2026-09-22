-- Migration 0016: Expanded Enterprise CIS Benchmarks (MySQL 8.0, Oracle 19c, Cisco IOS-XE)
-- Multi-framework compliance mappings to NIST SP 800-53, PCI-DSS 4.0, CIS Controls v8.

-- 1. POLICY: CIS MySQL 8.0 Benchmark
INSERT INTO policies (id, name, technology_type, owner_user_id, status, description)
VALUES (
  'cccccccc-cccc-cccc-cccc-000000000001',
  'CIS MySQL 8.0 Benchmark Level 1',
  'mysql',
  '00000000-0000-0000-0000-000000000001',
  'active',
  'CIS Level 1 security hardening benchmark for MySQL 8.0 databases aligned with NIST SP 800-53 and PCI-DSS 4.0'
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name, description = EXCLUDED.description, status = EXCLUDED.status, updated_at = now();

INSERT INTO policy_versions (
  id, policy_id, version_number, status, change_summary,
  published_by, published_at, effective_from
) VALUES (
  'cccccccc-cccc-cccc-cccc-000000000002',
  'cccccccc-cccc-cccc-cccc-000000000001',
  1,
  'published',
  'Initial CIS MySQL 8.0 Benchmark Controls',
  '00000000-0000-0000-0000-000000000001',
  now(),
  now()
)
ON CONFLICT (id) DO UPDATE
SET status = EXCLUDED.status, change_summary = EXCLUDED.change_summary, updated_at = now();

-- MySQL Controls
INSERT INTO controls (
  id, policy_version_id, control_code, title, description, severity,
  expected_value, check_logic, remediation, rollback, enabled
) VALUES
(
  'cccccccc-cccc-cccc-cccc-000000000011',
  'cccccccc-cccc-cccc-cccc-000000000002',
  'CIS-MYSQL-INFILE-01',
  'Disable local_infile',
  'Disabling local_infile prevents clients from reading arbitrary server files',
  'high',
  '{"local_infile":"OFF"}'::jsonb,
  '{"plugin":"database-mysql","rule":"mysql_local_infile_disabled"}'::jsonb,
  'SET GLOBAL local_infile = OFF;',
  'SET GLOBAL local_infile = ON;',
  true
),
(
  'cccccccc-cccc-cccc-cccc-000000000012',
  'cccccccc-cccc-cccc-cccc-000000000002',
  'CIS-MYSQL-LOG-01',
  'Enable Error Logging',
  'Error logging captures critical connection and server error states',
  'medium',
  '{"log_error":"enabled"}'::jsonb,
  '{"plugin":"database-mysql","rule":"mysql_log_error_enabled"}'::jsonb,
  'Configure log_error in my.cnf',
  'Unset log_error in my.cnf',
  true
),
(
  'cccccccc-cccc-cccc-cccc-000000000013',
  'cccccccc-cccc-cccc-cccc-000000000002',
  'CIS-MYSQL-SSL-01',
  'Enable SSL/TLS Encryption',
  'Mandate TLS encryption for all client connections',
  'critical',
  '{"have_ssl":"YES"}'::jsonb,
  '{"plugin":"database-mysql","rule":"mysql_have_ssl_enabled"}'::jsonb,
  'Configure ssl-ca, ssl-cert, and ssl-key in my.cnf',
  'Remove SSL configurations',
  true
)
ON CONFLICT (id) DO UPDATE
SET expected_value = EXCLUDED.expected_value, check_logic = EXCLUDED.check_logic, updated_at = now();

-- 2. POLICY: CIS Oracle Database 19c Benchmark
INSERT INTO policies (id, name, technology_type, owner_user_id, status, description)
VALUES (
  'dddddddd-dddd-dddd-dddd-000000000001',
  'CIS Oracle Database 19c Benchmark Level 1',
  'oracle',
  '00000000-0000-0000-0000-000000000001',
  'active',
  'CIS Level 1 security hardening benchmark for Oracle Database 19c aligned with NIST SP 800-53 and PCI-DSS 4.0'
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name, description = EXCLUDED.description, status = EXCLUDED.status, updated_at = now();

INSERT INTO policy_versions (
  id, policy_id, version_number, status, change_summary,
  published_by, published_at, effective_from
) VALUES (
  'dddddddd-dddd-dddd-dddd-000000000002',
  'dddddddd-dddd-dddd-dddd-000000000001',
  1,
  'published',
  'Initial CIS Oracle Database 19c Benchmark Controls',
  '00000000-0000-0000-0000-000000000001',
  now(),
  now()
)
ON CONFLICT (id) DO UPDATE
SET status = EXCLUDED.status, change_summary = EXCLUDED.change_summary, updated_at = now();

-- Oracle Controls
INSERT INTO controls (
  id, policy_version_id, control_code, title, description, severity,
  expected_value, check_logic, remediation, rollback, enabled
) VALUES
(
  'dddddddd-dddd-dddd-dddd-000000000011',
  'dddddddd-dddd-dddd-dddd-000000000002',
  'CIS-ORA-AUDIT-01',
  'Enable Database Audit Trail',
  'Enables audit recording for privileged DBA commands and logins',
  'critical',
  '{"audit_trail":"DB"}'::jsonb,
  '{"plugin":"database-oracle","rule":"oracle_audit_trail_enabled"}'::jsonb,
  'ALTER SYSTEM SET audit_trail = DB SCOPE=SPFILE;',
  'ALTER SYSTEM SET audit_trail = NONE SCOPE=SPFILE;',
  true
),
(
  'dddddddd-dddd-dddd-dddd-000000000012',
  'dddddddd-dddd-dddd-dddd-000000000002',
  'CIS-ORA-PWFILE-01',
  'Restrict Remote Login Passwordfile to Exclusive',
  'Ensures only authorized administrators authenticate over remote SQL*Net',
  'high',
  '{"remote_login_passwordfile":"EXCLUSIVE"}'::jsonb,
  '{"plugin":"database-oracle","rule":"oracle_remote_login_passwordfile"}'::jsonb,
  'ALTER SYSTEM SET remote_login_passwordfile = EXCLUSIVE SCOPE=SPFILE;',
  'ALTER SYSTEM SET remote_login_passwordfile = SHARED SCOPE=SPFILE;',
  true
)
ON CONFLICT (id) DO UPDATE
SET expected_value = EXCLUDED.expected_value, check_logic = EXCLUDED.check_logic, updated_at = now();

-- 3. Additional Controls for Cisco IOS-XE
INSERT INTO controls (
  id, policy_version_id, control_code, title, description, severity,
  expected_value, check_logic, remediation, rollback, enabled
) VALUES
(
  'aaaaaaaa-aaaa-aaaa-aaaa-000000000015',
  'aaaaaaaa-aaaa-aaaa-aaaa-000000000002',
  'CIS-CISCO-BANNER-01',
  'Configure Warning Banner',
  'Enforce MOTD warning banner for unauthorized access deterrence',
  'low',
  '{"banner_configured":"yes"}'::jsonb,
  '{"plugin":"network-device","rule":"cisco_login_banner"}'::jsonb,
  'banner motd ^ Authorized Access Only ^',
  'no banner motd',
  true
),
(
  'aaaaaaaa-aaaa-aaaa-aaaa-000000000016',
  'aaaaaaaa-aaaa-aaaa-aaaa-000000000002',
  'CIS-CISCO-LOG-01',
  'Configure Remote Syslog Logging Host',
  'Forward all logging immediately to remote SIEM storage',
  'high',
  '{"remote_syslog_configured":"yes"}'::jsonb,
  '{"plugin":"network-device","rule":"cisco_syslog_host"}'::jsonb,
  'logging host 10.0.0.50',
  'no logging host 10.0.0.50',
  true
)
ON CONFLICT (id) DO UPDATE
SET expected_value = EXCLUDED.expected_value, check_logic = EXCLUDED.check_logic, updated_at = now();
