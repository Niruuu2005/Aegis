import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { ScapParserService } from '../src/scap/scapParserService.js';
import { pool } from '../src/db/index.js';

describe('Domain 3.14: SCAP / XCCDF / OVAL Benchmark XML Parser', () => {
  after(async () => {
    try {
      await pool.end();
    } catch {}
  });

  const sampleXccdfXml = `<?xml version="1.0" encoding="UTF-8"?>
<Benchmark xmlns="http://checklists.nist.gov/xccdf/1.2" id="xccdf_org.ssgproject.content_benchmark_RHEL-9">
  <status date="2026-01-15">accepted</status>
  <title>CIS Red Hat Enterprise Linux 9 Benchmark</title>
  <description>Official benchmark checklist imported via SCAP/XCCDF.</description>
  <version>1.0.0</version>
  <Profile id="xccdf_org.ssgproject.content_profile_standard">
    <title>Standard System Security Profile</title>
  </Profile>
  <Group id="xccdf_org.ssgproject.content_group_services">
    <title>Services</title>
    <Rule id="xccdf_org.ssgproject.content_rule_sshd_disable_root_login" severity="critical">
      <title>Disable SSH Root Login</title>
      <description>Direct root login over SSH should be disabled.</description>
      <check system="http://oval.mitre.org/XMLSchema/oval-definitions-5">
        <check-export value="grep '^PermitRootLogin' /etc/ssh/sshd_config"/>
      </check>
      <fix system="urn:xccdf:fix:script:sh">sed -i 's/^#\\?PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config</fix>
    </Rule>
    <Rule id="xccdf_org.ssgproject.content_rule_password_min_len" severity="high">
      <title>Ensure Minimum Password Length 14</title>
      <description>Passwords must be at least 14 characters.</description>
      <check system="http://oval.mitre.org/XMLSchema/oval-definitions-5">
        <check-export value="grep '^PASS_MIN_LEN' /etc/login.defs"/>
      </check>
      <fix system="urn:xccdf:fix:script:sh">sed -i 's/^#\\?PASS_MIN_LEN.*/PASS_MIN_LEN 14/' /etc/login.defs</fix>
    </Rule>
  </Group>
</Benchmark>`;

  test('parseXccdf correctly parses benchmark metadata and rules', () => {
    const parsed = ScapParserService.parseXccdf(sampleXccdfXml);
    assert.equal(parsed.benchmarkId, 'xccdf_org.ssgproject.content_benchmark_RHEL-9');
    assert.equal(parsed.title, 'CIS Red Hat Enterprise Linux 9 Benchmark');
    assert.equal(parsed.version, 'v1.0.0');
    assert.equal(parsed.platform, 'linux');
    assert.equal(parsed.rules.length, 2);

    const r1 = parsed.rules[0];
    assert.equal(r1.scapRuleId, 'xccdf_org.ssgproject.content_rule_sshd_disable_root_login');
    assert.equal(r1.title, 'Disable SSH Root Login');
    assert.equal(r1.severity, 'critical');
    assert.ok(r1.commandAssertion.includes('PermitRootLogin'));
    assert.ok(r1.remediationScript.includes('sed -i'));

    const r2 = parsed.rules[1];
    assert.equal(r2.severity, 'high');
    assert.ok(r2.commandAssertion.includes('PASS_MIN_LEN'));
  });

  test('parseXccdf rejects empty XML with 400 validation error', () => {
    assert.throws(
      () => ScapParserService.parseXccdf(''),
      /SCAP XML content cannot be empty/
    );
  });


  test('parseXccdf successfully parses namespaced DISA STIG / NIST SCAP 1.3 datastreams', () => {
    const stigXml = `<?xml version="1.0" encoding="UTF-8"?>
<xccdf:Benchmark xmlns:xccdf="http://checklists.nist.gov/xccdf/1.2" id="xccdf_mil.disa.stig_benchmark_RHEL-9-STIG">
  <xccdf:title><![CDATA[DISA Red Hat Enterprise Linux 9 STIG]]></xccdf:title>
  <xccdf:description><![CDATA[The Red Hat Enterprise Linux 9 Security Technical Implementation Guide (STIG).]]></xccdf:description>
  <xccdf:version>1.3.0</xccdf:version>
  <xccdf:Rule id="xccdf_mil.disa.stig_rule_SV-257777r928888_rule" severity="high">
    <xccdf:title>RHEL 9 must disable the core dump backtraces.</xccdf:title>
    <xccdf:description>Core dump backtraces contain sensitive process memory.</xccdf:description>
    <xccdf:check system="http://oval.mitre.org/XMLSchema/oval-definitions-5">
      <xccdf:check-content-ref name="oval:ssg-coredump_disable_backtraces:def:1"/>
    </xccdf:check>
    <xccdf:fix system="urn:xccdf:fix:script:sh">echo "ProcessSizeMax=0" >> /etc/systemd/coredump.conf</xccdf:fix>
  </xccdf:Rule>
</xccdf:Benchmark>`;

    const parsed = ScapParserService.parseXccdf(stigXml);
    assert.equal(parsed.benchmarkId, 'xccdf_mil.disa.stig_benchmark_RHEL-9-STIG');
    assert.equal(parsed.title, 'DISA Red Hat Enterprise Linux 9 STIG');
    assert.equal(parsed.version, 'v1.3.0');
    assert.equal(parsed.rules.length, 1);
    assert.equal(parsed.rules[0].severity, 'high');
    assert.ok(parsed.rules[0].commandAssertion.includes('oval:ssg-coredump_disable_backtraces'));
    assert.ok(parsed.rules[0].remediationScript.includes('ProcessSizeMax=0'));
  });

  test('ingestScapBenchmark saves parsed benchmark into policy_db', async () => {
    const result = await ScapParserService.ingestScapBenchmark(sampleXccdfXml, { autoPublish: true });
    assert.ok(result.policyId);
    assert.ok(result.versionId);
    assert.equal(result.rulesImported, 2);
    assert.equal(result.benchmark.title, 'CIS Red Hat Enterprise Linux 9 Benchmark');
  });
});
