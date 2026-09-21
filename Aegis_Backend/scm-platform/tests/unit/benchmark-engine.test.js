const assert = require('node:assert/strict');
const test = require('node:test');
const { loadProfile, listAvailableProfiles } = require('../../packages/benchmark-engine');
const { getVaultCredential } = require('../../packages/integrations/vault');
const { generateRemediationArtifacts, executeRemediation } = require('../../packages/scanner-plugins/remediation');

test('benchmark-engine loads and validates cis-linux-l1 profile', () => {
  const profile = loadProfile('cis-linux-l1.json');
  assert.equal(profile.technology_type, 'linux');
  assert.ok(Array.isArray(profile.controls));
  assert.ok(profile.controls.length >= 5);

  const rootLogin = profile.controls.find(c => c.control_code === 'CIS-LNX-SSH-01');
  assert.ok(rootLogin);
  assert.equal(rootLogin.severity, 'critical');
  assert.deepEqual(rootLogin.expected_value, { PermitRootLogin: 'no' });
  assert.ok(rootLogin.mappings.length >= 3);
});

test('benchmark-engine lists available profile files', () => {
  const profiles = listAvailableProfiles();
  assert.ok(profiles.includes('cis-linux-l1.json'));
});

test('vault adapter resolves credential by identifier', async () => {
  const cred = await getVaultCredential('lab-linux-01');
  assert.ok(cred);
  assert.equal(cred.username, 'scan');
  assert.equal(cred.secret, 'ChangeMeLab!');
});

test('remediation engine generates dry-run preview and Ansible playbooks', async () => {
  const control = {
    control_code: 'CIS-LNX-SSH-01',
    title: 'Disable SSH Root Login',
    remediation: 'sed -i -E "s/^#?PermitRootLogin.*/PermitRootLogin no/" /etc/ssh/sshd_config',
    rollback: 'sed -i -E "s/^PermitRootLogin.*/PermitRootLogin yes/" /etc/ssh/sshd_config'
  };
  const asset = { hostname: 'prod-srv-01', technology_type: 'linux' };

  const artifacts = generateRemediationArtifacts(control, asset);
  assert.ok(artifacts.bash_script.includes('PermitRootLogin no'));
  assert.ok(artifacts.ansible_playbook.includes('hosts: prod-srv-01'));

  const dryRunRes = await executeRemediation({ asset, control, dryRun: true });
  assert.equal(dryRunRes.success, true);
  assert.equal(dryRunRes.dry_run, true);
  assert.ok(dryRunRes.execution_log.includes('[DRY-RUN]'));
});
