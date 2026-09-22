const assert = require('node:assert/strict');
const test = require('node:test');
const { calculateComplianceMatrix } = require('../../apps/api-server/src/compliance-frameworks');

function dbWith(rows) {
  return {
    async query() {
      return { rows };
    }
  };
}

test('empty framework scopes are not assessed rather than compliant', async () => {
  const result = await calculateComplianceMatrix(dbWith([]));

  assert.equal(result.frameworks.length, 4);
  for (const framework of result.frameworks) {
    assert.equal(framework.total_controls, 0);
    assert.equal(framework.compliance_percentage, null);
    assert.equal(framework.passed_controls, 0);
    assert.equal(framework.failed_controls, 0);
  }
});

test('framework compliance is calculated only from mapped controls and findings', async () => {
  const result = await calculateComplianceMatrix(dbWith([
    {
      framework: 'CIS',
      framework_version: 'v8',
      framework_control_id: 'CIS-1',
      mapping_strength: 'primary',
      control_id: 'control-1',
      control_code: 'CTRL-1',
      title: 'Control 1',
      severity: 'high',
      policy_name: 'Linux baseline',
      has_open_finding: false
    },
    {
      framework: 'CIS',
      framework_version: 'v8',
      framework_control_id: 'CIS-2',
      mapping_strength: 'secondary',
      control_id: 'control-2',
      control_code: 'CTRL-2',
      title: 'Control 2',
      severity: 'critical',
      policy_name: 'Linux baseline',
      has_open_finding: true
    }
  ]));

  const cis = result.frameworks.find((framework) => framework.name === 'CIS');
  assert.equal(cis.total_controls, 2);
  assert.equal(cis.passed_controls, 1);
  assert.equal(cis.failed_controls, 1);
  assert.equal(cis.compliance_percentage, 50);
  assert.equal(cis.critical_failures, 1);
});
