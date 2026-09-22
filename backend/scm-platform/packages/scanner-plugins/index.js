const fixtureLinux = require('./fixture-linux');
const sshLinux = require('./ssh-linux');
const winrmWindows = require('./winrm-windows');
const databaseSql = require('./database-sql');
const databaseMysql = require('./database-mysql');
const databaseOracle = require('./database-oracle');
const networkDevice = require('./network-device');

const PLUGINS = {
  'fixture-linux': fixtureLinux,
  'ssh-linux': sshLinux,
  'winrm-windows': winrmWindows,
  'database-sql': databaseSql,
  'database-mysql': databaseMysql,
  'database-oracle': databaseOracle,
  'network-device': networkDevice
};

function getPlugin(name) {
  return PLUGINS[name] || fixtureLinux;
}

function scannerMode() {
  return (process.env.SCANNER_MODE || 'fixture').toLowerCase();
}

async function evaluateControl({ asset, control, credential, transport }) {
  const logic = typeof control.check_logic === 'string'
    ? JSON.parse(control.check_logic || '{}')
    : (control.check_logic || {});

  let pluginName = logic.plugin || 'fixture-linux';
  let controlForPlugin = control;
  // In fixture mode, force live plugins down to fixture when no transport injected
  if (scannerMode() === 'fixture' && (pluginName === 'ssh-linux' || pluginName === 'winrm-windows') && !transport) {
    pluginName = 'fixture-linux';
    controlForPlugin = {
      ...control,
      check_logic: { ...logic, plugin: 'fixture-linux' }
    };
  }

  const plugin = getPlugin(pluginName);
  const result = await Promise.resolve(plugin.evaluate({
    asset,
    control: controlForPlugin,
    credential,
    transport
  }));
  return result;
}

module.exports = {
  evaluateControl,
  getPlugin,
  scannerMode,
  PLUGINS
};
