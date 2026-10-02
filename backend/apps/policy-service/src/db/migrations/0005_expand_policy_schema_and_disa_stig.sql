-- 0005_expand_policy_schema_and_disa_stig.sql
-- Module 3: OPA/Rego, SCAP, DISA STIG, Custom Policies & Waiver Governance

-- 1. Expand framework_mappings to allow DISA and international standards
ALTER TABLE framework_mappings DROP CONSTRAINT IF EXISTS framework_mappings_framework_name_check;
ALTER TABLE framework_mappings ADD CONSTRAINT framework_mappings_framework_name_check 
    CHECK (framework_name IN ('CIS', 'NIST', 'PCI-DSS', 'ISO-27001', 'DISA', 'DISA-STIG', 'SOC2'));

-- 2. Expand controls table for OPA/Rego and SCAP traceability
ALTER TABLE controls ADD COLUMN IF NOT EXISTS rego_rule TEXT;
ALTER TABLE controls ADD COLUMN IF NOT EXISTS scap_rule_id VARCHAR(100);
ALTER TABLE controls ADD COLUMN IF NOT EXISTS is_custom BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Create policy_waivers table for Formal Exception & Waiver Governance (Item 3.17)
CREATE TABLE IF NOT EXISTS policy_waivers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id UUID NOT NULL,
    control_code VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN ('PENDING_APPROVAL', 'ACTIVE_WAIVER', 'EXPIRED', 'REVOKED')),
    justification TEXT NOT NULL,
    compensating_controls TEXT NOT NULL,
    requested_by VARCHAR(100) NOT NULL,
    approved_by VARCHAR(100),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_policy_waivers_asset ON policy_waivers(asset_id);
CREATE INDEX IF NOT EXISTS idx_policy_waivers_status ON policy_waivers(status);
CREATE INDEX IF NOT EXISTS idx_policy_waivers_control ON policy_waivers(control_code);

-- 4. Seed DISA STIG Benchmark for Red Hat Enterprise Linux (Item 3.15)
DO $$
DECLARE
    rhel_policy_id UUID;
    rhel_version_id UUID;
    win_policy_id UUID;
    win_version_id UUID;
    ctrl_id UUID;
BEGIN
    -- RHEL DISA STIG Policy
    INSERT INTO policies (name, code, description, target_platform)
    VALUES (
        'DoD DISA STIG Red Hat Enterprise Linux 8/9 Benchmark',
        'DISA-STIG-RHEL-V1R1',
        'United States Department of Defense Security Technical Implementation Guide for Red Hat Enterprise Linux.',
        'linux'
    )
    ON CONFLICT (code) DO UPDATE SET updated_at = NOW()
    RETURNING id INTO rhel_policy_id;

    INSERT INTO policy_versions (policy_id, version, status, description, published_at)
    VALUES (
        rhel_policy_id,
        'v1.0.0',
        'published',
        'Official DISA STIG RHEL Benchmark release V1R1.',
        NOW()
    )
    ON CONFLICT (policy_id, version) DO UPDATE SET status = 'published'
    RETURNING id INTO rhel_version_id;

    -- Control V-230221: SSH FIPS Ciphers
    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, rego_rule, scap_rule_id)
    VALUES (
        rhel_version_id,
        'V-230221',
        'Ensure RHEL SSH server uses FIPS-validated ciphers',
        'The SSH daemon must be configured to only use FIPS-approved cryptographic ciphers.',
        'high',
        'linux',
        'grep "^Ciphers" /etc/ssh/sshd_config',
        'contains',
        '{"value": "aes256-gcm@openssh.com"}'::jsonb,
        'sed -i "s/^#\?Ciphers.*/Ciphers chacha20-poly1305@openssh.com,aes256-gcm@openssh.com/" /etc/ssh/sshd_config',
        'package aegis.disa\ndefault compliant = false\ncompliant { contains(input.output, "aes256-gcm@openssh.com") }',
        'xccdf_mil.disa.stig_rule_SV-230221r627750_rule'
    )
    ON CONFLICT (policy_version_id, control_code) DO NOTHING
    RETURNING id INTO ctrl_id;

    IF ctrl_id IS NOT NULL THEN
        INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
        VALUES 
            (ctrl_id, 'DISA-STIG', 'V1R1', 'V-230221', 'direct'),
            (ctrl_id, 'NIST', 'Rev 5', 'SC-13', 'direct'),
            (ctrl_id, 'CIS', 'v8', '4.1', 'related')
        ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;
    END IF;

    -- Control V-230230: SSH Root Login Disabled
    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, rego_rule, scap_rule_id)
    VALUES (
        rhel_version_id,
        'V-230230',
        'Ensure RHEL SSH daemon disables direct root login',
        'Direct root login over SSH poses a critical security risk and must be disabled.',
        'critical',
        'linux',
        'grep "^PermitRootLogin" /etc/ssh/sshd_config',
        'equals',
        '{"value": "PermitRootLogin no"}'::jsonb,
        'sed -i "s/^#\?PermitRootLogin.*/PermitRootLogin no/" /etc/ssh/sshd_config',
        'package aegis.disa\ndefault compliant = false\ncompliant { input.output == "PermitRootLogin no" }',
        'xccdf_mil.disa.stig_rule_SV-230230r627759_rule'
    )
    ON CONFLICT (policy_version_id, control_code) DO NOTHING
    RETURNING id INTO ctrl_id;

    IF ctrl_id IS NOT NULL THEN
        INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
        VALUES 
            (ctrl_id, 'DISA-STIG', 'V1R1', 'V-230230', 'direct'),
            (ctrl_id, 'NIST', 'Rev 5', 'AC-6', 'direct'),
            (ctrl_id, 'PCI-DSS', 'v4.0', '8.2.1', 'direct')
        ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;
    END IF;

    -- Control V-230380: Password Length >= 15
    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, rego_rule, scap_rule_id)
    VALUES (
        rhel_version_id,
        'V-230380',
        'Ensure RHEL minimum password length is at least 15 characters',
        'DoD policy mandates minimum password length of 15 characters or greater.',
        'high',
        'linux',
        'grep "^PASS_MIN_LEN" /etc/login.defs',
        'numeric_gte',
        '{"value": 15}'::jsonb,
        'sed -i "s/^#\?PASS_MIN_LEN.*/PASS_MIN_LEN 15/" /etc/login.defs',
        'package aegis.disa\ndefault compliant = false\ncompliant { to_number(regex.find_all_string_submatch_n("PASS_MIN_LEN\\s+([0-9]+)", input.output, 1)[0][1]) >= 15 }',
        'xccdf_mil.disa.stig_rule_SV-230380r627909_rule'
    )
    ON CONFLICT (policy_version_id, control_code) DO NOTHING
    RETURNING id INTO ctrl_id;

    IF ctrl_id IS NOT NULL THEN
        INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
        VALUES 
            (ctrl_id, 'DISA-STIG', 'V1R1', 'V-230380', 'direct'),
            (ctrl_id, 'NIST', 'Rev 5', 'IA-5(1)', 'direct')
        ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;
    END IF;

    -- Windows DISA STIG Policy
    INSERT INTO policies (name, code, description, target_platform)
    VALUES (
        'DoD DISA STIG Windows Server 2022 Benchmark',
        'DISA-STIG-WIN2022-V1R1',
        'United States Department of Defense Security Technical Implementation Guide for Microsoft Windows Server 2022.',
        'windows'
    )
    ON CONFLICT (code) DO UPDATE SET updated_at = NOW()
    RETURNING id INTO win_policy_id;

    INSERT INTO policy_versions (policy_id, version, status, description, published_at)
    VALUES (
        win_policy_id,
        'v1.0.0',
        'published',
        'Official DISA STIG Windows Server 2022 Benchmark release V1R1.',
        NOW()
    )
    ON CONFLICT (policy_id, version) DO UPDATE SET status = 'published'
    RETURNING id INTO win_version_id;

    -- Control V-254270: UAC Elevation Requirement
    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, rego_rule, scap_rule_id)
    VALUES (
        win_version_id,
        'V-254270',
        'Ensure Windows UAC requires elevation prompt for administrators',
        'User Account Control behavior for administrators must prompt for consent on secure desktop.',
        'high',
        'windows',
        'Get-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "ConsentPromptBehaviorAdmin"',
        'contains',
        '{"value": "ConsentPromptBehaviorAdmin : 2"}'::jsonb,
        'Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "ConsentPromptBehaviorAdmin" -Value 2',
        'package aegis.disa\ndefault compliant = false\ncompliant { contains(input.output, "ConsentPromptBehaviorAdmin : 2") }',
        'xccdf_mil.disa.stig_rule_SV-254270r848900_rule'
    )
    ON CONFLICT (policy_version_id, control_code) DO NOTHING
    RETURNING id INTO ctrl_id;

    IF ctrl_id IS NOT NULL THEN
        INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
        VALUES 
            (ctrl_id, 'DISA-STIG', 'V1R1', 'V-254270', 'direct'),
            (ctrl_id, 'NIST', 'Rev 5', 'AC-6(1)', 'direct')
        ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;
    END IF;

    -- Control V-254320: SMBv1 Disabled
    INSERT INTO controls (policy_version_id, control_code, title, description, severity, platform, command_assertion, operator, expected_value, remediation_script, rego_rule, scap_rule_id)
    VALUES (
        win_version_id,
        'V-254320',
        'Ensure SMBv1 protocol driver is completely disabled',
        'SMBv1 is an obsolete protocol with critical vulnerabilities (e.g. EternalBlue) and must be disabled.',
        'critical',
        'windows',
        'Get-WindowsOptionalFeature -Online -FeatureName SMB1Protocol',
        'contains',
        '{"value": "State : Disabled"}'::jsonb,
        'Disable-WindowsOptionalFeature -Online -FeatureName SMB1Protocol -NoRestart',
        'package aegis.disa\ndefault compliant = false\ncompliant { contains(input.output, "State : Disabled") }',
        'xccdf_mil.disa.stig_rule_SV-254320r848950_rule'
    )
    ON CONFLICT (policy_version_id, control_code) DO NOTHING
    RETURNING id INTO ctrl_id;

    IF ctrl_id IS NOT NULL THEN
        INSERT INTO framework_mappings (control_id, framework_name, framework_version, framework_control_id, mapping_strength)
        VALUES 
            (ctrl_id, 'DISA-STIG', 'V1R1', 'V-254320', 'direct'),
            (ctrl_id, 'NIST', 'Rev 5', 'CM-7', 'direct'),
            (ctrl_id, 'PCI-DSS', 'v4.0', '2.2.4', 'direct')
        ON CONFLICT (control_id, framework_name, framework_control_id) DO NOTHING;
    END IF;
END $$;
