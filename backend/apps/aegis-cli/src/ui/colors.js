// Pure ANSI escape color styling (zero external dependencies)
const isColorSupported = !process.env.NO_COLOR && (process.stdout.isTTY || process.env.FORCE_COLOR === '1');

const format = (open, close) => (str = '') => {
  if (!isColorSupported) return String(str);
  return `\x1b[${open}m${str}\x1b[${close}m`;
};

export const colors = {
  reset: format(0, 0),
  bold: format(1, 22),
  dim: format(2, 22),
  italic: format(3, 23),
  underline: format(4, 24),
  inverse: format(7, 27),

  black: format(30, 39),
  red: format(31, 39),
  green: format(32, 39),
  yellow: format(33, 39),
  blue: format(34, 39),
  magenta: format(35, 39),
  cyan: format(36, 39),
  white: format(37, 39),
  gray: format(90, 39),

  bgBlack: format(40, 49),
  bgRed: format(41, 49),
  bgGreen: format(42, 49),
  bgYellow: format(43, 49),
  bgBlue: format(44, 49),
  bgMagenta: format(45, 49),
  bgCyan: format(46, 49),
  bgWhite: format(47, 49),

  // SCM Semantic Colors
  pass: format(32, 39), // green
  fail: format(31, 39), // red
  drift: format(33, 39), // yellow
  info: format(36, 39), // cyan
  muted: format(90, 39), // gray
  banner: (str) => colors.bold(colors.cyan(str)),
  highlight: (str) => colors.bold(colors.white(str))
};
