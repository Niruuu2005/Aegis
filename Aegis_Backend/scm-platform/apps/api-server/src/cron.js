/**
 * Minimal 5-field cron next-fire calculator (minute hour dom month dow).
 * Supports numbers, *, ranges (1-5), lists (1,2,5), and steps (*\/15, 1-30\/5).
 * Does not support names (JAN, MON) or special chars (L, W, #).
 */

function parseField(field, min, max) {
  const allowed = new Set();
  for (const part of String(field).split(',')) {
    const stepMatch = part.match(/^(.+)\/(\d+)$/);
    let rangePart = part;
    let step = 1;
    if (stepMatch) {
      rangePart = stepMatch[1];
      step = Number(stepMatch[2]);
      if (!Number.isFinite(step) || step < 1) {
        throw new Error(`invalid cron step: ${part}`);
      }
    }

    let start;
    let end;
    if (rangePart === '*') {
      start = min;
      end = max;
    } else if (rangePart.includes('-')) {
      const [a, b] = rangePart.split('-').map(Number);
      start = a;
      end = b;
    } else {
      start = Number(rangePart);
      end = start;
    }

    if (![start, end].every((n) => Number.isFinite(n) && n >= min && n <= max)) {
      throw new Error(`invalid cron field value: ${part}`);
    }
    for (let i = start; i <= end; i += step) {
      allowed.add(i);
    }
  }
  return allowed;
}

function parseCron(expression) {
  const parts = String(expression || '').trim().split(/\s+/);
  if (parts.length !== 5) {
    throw new Error('cron must have 5 fields: m h dom mon dow');
  }
  return {
    minutes: parseField(parts[0], 0, 59),
    hours: parseField(parts[1], 0, 23),
    doms: parseField(parts[2], 1, 31),
    months: parseField(parts[3], 1, 12),
    dows: parseField(parts[4], 0, 6)
  };
}

function matchesDate(parsed, date) {
  const minute = date.getUTCMinutes();
  const hour = date.getUTCHours();
  const dom = date.getUTCDate();
  const month = date.getUTCMonth() + 1;
  const dow = date.getUTCDay();
  return (
    parsed.minutes.has(minute) &&
    parsed.hours.has(hour) &&
    parsed.doms.has(dom) &&
    parsed.months.has(month) &&
    parsed.dows.has(dow)
  );
}

/**
 * Return the next Date strictly after `from` that matches the cron (UTC).
 */
function nextRunAfter(cronExpression, from = new Date()) {
  const parsed = parseCron(cronExpression);
  const cursor = new Date(from.getTime());
  cursor.setUTCSeconds(0, 0);
  cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);

  // Search up to ~2 years of minutes
  const limit = 2 * 366 * 24 * 60;
  for (let i = 0; i < limit; i += 1) {
    if (matchesDate(parsed, cursor)) {
      return new Date(cursor.getTime());
    }
    cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
  }
  throw new Error(`no next run found for cron: ${cronExpression}`);
}

function assertValidCron(expression) {
  parseCron(expression);
  nextRunAfter(expression, new Date());
}

module.exports = {
  parseCron,
  nextRunAfter,
  assertValidCron
};
