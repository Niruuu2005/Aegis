const ALLOWED_EQUALITY_COLUMNS = new Set([
  'technology_type',
  'environment',
  'criticality',
  'status',
  'hostname'
]);

const TAG_KEY_RE = /^[a-zA-Z0-9_]{1,64}$/;

/**
 * Build a parameterized WHERE clause for dynamic asset group queries.
 * Rejects unknown columns and unsafe tag keys.
 * @returns {{ sql: string, values: any[] }}
 */
function buildDynamicAssetFilter(query) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) {
    const err = new Error('dynamic group query must be an object');
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  let sql = '';
  const values = [];
  let c = 1;

  for (const [k, v] of Object.entries(query)) {
    if (k === 'tags') {
      if (v === null || typeof v !== 'object' || Array.isArray(v)) {
        const err = new Error('query.tags must be an object');
        err.code = 'VALIDATION_ERROR';
        throw err;
      }
      for (const [tk, tv] of Object.entries(v)) {
        if (!TAG_KEY_RE.test(tk)) {
          const err = new Error(`invalid tag key: ${tk}`);
          err.code = 'VALIDATION_ERROR';
          throw err;
        }
        // Containment avoids interpolating the key into SQL identifiers.
        // Preserve boolean/number/null so tags @> matches stored JSONB types.
        const fragment = {};
        if (tv === null || typeof tv === 'boolean' || typeof tv === 'number') {
          fragment[tk] = tv;
        } else {
          fragment[tk] = String(tv);
        }
        sql += ` AND tags @> $${c++}::jsonb`;
        values.push(JSON.stringify(fragment));
      }
      continue;
    }

    if (!ALLOWED_EQUALITY_COLUMNS.has(k)) {
      const err = new Error(`unsupported dynamic group filter: ${k}`);
      err.code = 'VALIDATION_ERROR';
      throw err;
    }

    if (v === undefined) continue;
    sql += ` AND ${k} = $${c++}`;
    values.push(v);
  }

  return { sql, values };
}

module.exports = {
  ALLOWED_EQUALITY_COLUMNS,
  TAG_KEY_RE,
  buildDynamicAssetFilter
};
