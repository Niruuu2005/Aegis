const assert = require('node:assert/strict');
const test = require('node:test');
const sshLinux = require('../../packages/scanner-plugins/ssh-linux');
const winrmWindows = require('../../packages/scanner-plugins/winrm-windows');
const { evaluateControl } = require('../../packages/scanner-plugins');

test('ssh-linux collects PermitRootLogin via injected transport', async () => {
  const transport = {
    exec: async () => ({ stdout: 'no\n', stderr: '', code: 0 })
  };
  const result = await sshLinux.evaluate({
    asset: { hostname: 'lab-linux', ip_address: '10.0.0.5' },
    control: {
      check_logic: { plugin: 'ssh-linux', rule: 'ssh_permit_root_login' },
      expected_value: { PermitRootLogin: 'no' }
    },
    credential: { username: 'scan', secret: 'x' },
    transport
  });
  assert.equal(result.result, 'pass');
  assert.equal(result.collection_method, 'ssh');
});

test('ssh-linux fails when PermitRootLogin is yes', async () => {
  const transport = {
    exec: async () => ({ stdout: 'yes\n', stderr: '', code: 0 })
  };
  const result = await sshLinux.evaluate({
    asset: { hostname: 'lab-linux' },
    control: {
      check_logic: { plugin: 'ssh-linux', rule: 'ssh_permit_root_login' },
      expected_value: { PermitRootLogin: 'no' }
    },
    credential: { username: 'scan', secret: 'x' },
    transport
  });
  assert.equal(result.result, 'fail');
});

test('winrm-windows collects RDP NLA via injected transport', async () => {
  const transport = {
    exec: async () => ({ stdout: '1\n', stderr: '', code: 0 })
  };
  const result = await winrmWindows.evaluate({
    asset: { hostname: 'lab-win' },
    control: {
      check_logic: { plugin: 'winrm-windows', rule: 'win_rdp_nla' },
      expected_value: { UserAuthentication: 1 }
    },
    credential: { username: 'Administrator', secret: 'x' },
    transport
  });
  assert.equal(result.result, 'pass');
  assert.equal(result.collection_method, 'winrm');
});

test('fixture mode remaps live plugins without transport', async () => {
  process.env.SCANNER_MODE = 'fixture';
  const result = await evaluateControl({
    asset: { hostname: 'linux-bad-01' },
    control: {
      check_logic: { plugin: 'ssh-linux', rule: 'ssh_permit_root_login' },
      expected_value: { PermitRootLogin: 'no' }
    },
    credential: null
  });
  assert.equal(result.result, 'fail');
  assert.equal(result.collection_method, 'fixture');
});
