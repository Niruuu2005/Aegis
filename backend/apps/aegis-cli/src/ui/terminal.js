import * as readline from 'node:readline';
import { colors } from './colors.js';

class TerminalSession {
  constructor() {
    this.rl = null;
    this.lines = [];
    this.waiters = [];
    this.isEof = false;
    this.initialized = false;
  }

  init() {
    if (this.initialized) return;
    this.initialized = true;

    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: false
    });

    this.rl.on('line', (line) => {
      if (this.waiters.length > 0) {
        const resolve = this.waiters.shift();
        resolve(line);
      } else {
        this.lines.push(line);
      }
    });

    this.rl.on('close', () => {
      this.isEof = true;
      while (this.waiters.length > 0) {
        const resolve = this.waiters.shift();
        resolve(null);
      }
    });

    this.rl.on('SIGINT', () => {
      console.log('\n' + colors.muted('Session interrupted. Exiting.'));
      process.exit(0);
    });
  }

  async ask(promptText = '') {
    this.init();
    if (promptText) {
      process.stdout.write(promptText);
    }

    if (this.lines.length > 0) {
      return this.lines.shift();
    }
    if (this.isEof) {
      return null;
    }

    return new Promise((resolve) => {
      this.waiters.push(resolve);
    });
  }

  async confirm(promptText, defaultYes = true) {
    const suffix = defaultYes ? colors.cyan('[Y/n]') : colors.cyan('[y/N]');
    const raw = await this.ask(`${colors.bold(promptText)} ${suffix}: `);
    if (raw === null) return null;
    const clean = raw.trim().toLowerCase();
    if (!clean) return defaultYes;
    return clean === 'y' || clean === 'yes';
  }

  async choice(promptText, options, defaultIndex = 0) {
    console.log(`\n${colors.bold(promptText)}`);
    options.forEach((opt, idx) => {
      const isDefault = idx === defaultIndex;
      const num = colors.bold(colors.cyan(`[${idx + 1}]`));
      const defMarker = isDefault ? colors.muted(' (default)') : '';
      console.log(`  ${num} ${opt.label}${defMarker}`);
    });

    while (true) {
      const raw = await this.ask(colors.cyan(`\nEnter choice [1-${options.length}] (default ${defaultIndex + 1}): `));
      if (raw === null) return null;
      const clean = raw.trim();
      if (!clean) {
        return options[defaultIndex].value;
      }
      const num = parseInt(clean, 10);
      if (!isNaN(num) && num >= 1 && num <= options.length) {
        return options[num - 1].value;
      }
      console.log(colors.yellow(`Please enter a valid choice between 1 and ${options.length}.`));
    }
  }

  close() {
    if (this.rl) {
      this.rl.close();
      this.rl = null;
    }
  }
}

export const term = new TerminalSession();
