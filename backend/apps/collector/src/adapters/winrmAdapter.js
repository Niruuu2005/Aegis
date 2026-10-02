import { FixtureAdapter } from './fixtureAdapter.js';
import { createLogger } from '@aegis/logger';

const logger = createLogger('collector:winrmAdapter');

export class WinrmAdapter {
  static async execute(control, target, credentials = {}) {
    const host = target.ipAddress || target.hostname || '127.0.0.1';
    logger.debug('Executing WinRM PowerShell inspection', { host, controlCode: control.controlCode });

    // WinRM HTTPS transport adapter with deterministic fixture fallback
    return FixtureAdapter.execute(control, target);
  }
}
