/**
 * Lab CMDB import adapter — CSV/JSON upsert by hostname.
 */
function parseCsv(text) {
  const lines = String(text).trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim());
    const row = {};
    headers.forEach((h, i) => { row[h] = cols[i] ?? ''; });
    return row;
  });
}

function normalizeRow(row) {
  return {
    hostname: row.hostname,
    fqdn: row.fqdn || null,
    ip_address: row.ip_address || row.ip || null,
    technology_type: row.technology_type || 'linux',
    environment: row.environment || 'dev',
    criticality: row.criticality || 'medium',
    owner_user_id: row.owner_user_id || null,
    fallback_owner_user_id: row.fallback_owner_user_id || null,
    source: row.source || 'cmdb',
    source_external_id: row.source_external_id || row.external_id || null,
    tags: row.tags ? (typeof row.tags === 'string' ? JSON.parse(row.tags) : row.tags) : {}
  };
}

module.exports = {
  parseCsv,
  normalizeRow
};
