import { colors } from './colors.js';
import { renderTable } from './table.js';
import { term } from './terminal.js';

/**
 * Interactive device selector with search filtering and direct numbered selection
 */
export async function selectDevice(assets) {
  if (!assets || assets.length === 0) {
    throw new Error('No devices available to select.');
  }

  let currentList = assets;

  while (true) {
    // Prepare table columns
    const columns = [
      { header: '#', key: 'index', minWidth: 3, align: 'right' },
      { header: 'HOSTNAME', key: 'host', minWidth: 19 },
      { header: 'ENDPOINT', key: 'endpoint', minWidth: 16 },
      { header: 'OS', key: 'os', minWidth: 8 },
      { header: 'ENV', key: 'env', minWidth: 7 },
      { header: 'STATUS', key: 'status', minWidth: 12 }
    ];

    const rows = currentList.map((asset, i) => {
      const port = asset.port || (asset.osType === 'windows' ? 5985 : 22);
      const endpoint = `${asset.ipAddress || '127.0.0.1'}:${port}`;
      const statusText = asset.posture || asset.status || 'ACTIVE';
      const coloredStatus = (statusText.includes('DRIFT') || statusText.includes('FAIL'))
        ? colors.fail(statusText)
        : colors.pass(statusText);

      return {
        index: colors.bold(colors.cyan(String(i + 1))),
        host: colors.bold(asset.hostname),
        endpoint: colors.muted(endpoint),
        os: asset.osType || 'linux',
        env: asset.environment || 'prod',
        status: coloredStatus
      };
    });

    console.log('\n' + renderTable(columns, rows));
    console.log(colors.muted(`Displaying ${currentList.length} device(s).`));

    const promptText = colors.cyan(
      `\nSelect device [1-${currentList.length}] (or type name to search, 'all' to reset, 'q' to quit): `
    );
    const input = await term.ask(promptText);

    if (input === null) {
      return null;
    }

    const trimmed = input.trim();
    if (!trimmed) {
      // Default to first device
      return currentList[0];
    }

    if (trimmed.toLowerCase() === 'q' || trimmed.toLowerCase() === 'quit') {
      console.log(colors.muted('\nOperation cancelled. Exiting.'));
      term.close();
      process.exit(0);
    }

    if (trimmed.toLowerCase() === 'all' || trimmed.toLowerCase() === 'reset') {
      currentList = assets;
      continue;
    }

    const num = parseInt(trimmed, 10);
    if (!isNaN(num) && num >= 1 && num <= currentList.length) {
      return currentList[num - 1];
    }

    // Otherwise, treat as filter search
    const query = trimmed.toLowerCase();
    const matched = assets.filter(a => 
      (a.hostname && a.hostname.toLowerCase().includes(query)) ||
      (a.ipAddress && a.ipAddress.toLowerCase().includes(query)) ||
      (a.osType && a.osType.toLowerCase().includes(query)) ||
      (a.environment && a.environment.toLowerCase().includes(query))
    );

    if (matched.length === 1) {
      console.log(colors.green(`✔ Matched device: ${matched[0].hostname}`));
      return matched[0];
    } else if (matched.length > 1) {
      console.log(colors.yellow(`Filtered fleet to ${matched.length} devices matching "${input}".`));
      currentList = matched;
    } else {
      console.log(colors.red(`No devices matched "${input}". Showing all devices.`));
      currentList = assets;
    }
  }
}

export async function promptConfirm(message, defaultYes = true) {
  return term.confirm(message, defaultYes);
}

export async function promptChoice(message, choices) {
  return term.choice(message, choices);
}
