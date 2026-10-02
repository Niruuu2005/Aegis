import { colors } from './colors.js';

/**
 * Strips ANSI codes to compute visual string length
 */
export function stringWidth(str) {
  return String(str).replace(/\x1b\[[0-9;]*m/g, '').length;
}

/**
 * Pads a string with ANSI formatting to a target width
 */
export function pad(str, width, align = 'left') {
  const s = String(str);
  const visualLen = stringWidth(s);
  if (visualLen >= width) return s;
  const padding = ' '.repeat(width - visualLen);
  return align === 'right' ? padding + s : s + padding;
}

/**
 * Renders an ASCII table with column headers
 */
export function renderTable(columns, rows) {
  // Determine max width for each column
  const widths = columns.map(col => {
    let max = stringWidth(col.header);
    for (const row of rows) {
      const val = row[col.key] !== undefined ? String(row[col.key]) : '';
      const w = stringWidth(val);
      if (w > max) max = w;
    }
    return Math.max(max, col.minWidth || 4);
  });

  const topBorder = '┌─' + widths.map(w => '─'.repeat(w)).join('─┬─') + '─┐';
  const headerDivider = '├─' + widths.map(w => '─'.repeat(w)).join('─┼─') + '─┤';
  const bottomBorder = '└─' + widths.map(w => '─'.repeat(w)).join('─┴─') + '─┘';

  const headerLine = '│ ' + columns.map((col, i) => {
    return colors.bold(colors.cyan(pad(col.header, widths[i], col.align || 'left')));
  }).join(' │ ') + ' │';

  const rowLines = rows.map(row => {
    return '│ ' + columns.map((col, i) => {
      const rawVal = row[col.key] !== undefined ? row[col.key] : '';
      return pad(rawVal, widths[i], col.align || 'left');
    }).join(' │ ') + ' │';
  });

  return [topBorder, headerLine, headerDivider, ...rowLines, bottomBorder].join('\n');
}
