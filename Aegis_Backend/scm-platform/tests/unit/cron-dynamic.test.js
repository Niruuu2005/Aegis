const assert = require('node:assert/strict');
const test = require('node:test');
const { nextRunAfter, assertValidCron } = require('../../apps/api-server/src/cron');
const { buildDynamicAssetFilter } = require('../../apps/api-server/src/dynamic-query');

test('cron nextRunAfter hourly advances to next hour', () => {
  const from = new Date('2026-01-01T10:15:00.000Z');
  const next = nextRunAfter('0 * * * *', from);
  assert.equal(next.toISOString(), '2026-01-01T11:00:00.000Z');
});

test('cron nextRunAfter daily at 02:00', () => {
  const from = new Date('2026-01-01T03:00:00.000Z');
  const next = nextRunAfter('0 2 * * *', from);
  assert.equal(next.toISOString(), '2026-01-02T02:00:00.000Z');
});

test('cron nextRunAfter weekly monday midnight', () => {
  // 2026-01-01 is Thursday; next Monday is 2026-01-05
  const from = new Date('2026-01-01T12:00:00.000Z');
  const next = nextRunAfter('0 0 * * 1', from);
  assert.equal(next.toISOString(), '2026-01-05T00:00:00.000Z');
});

test('assertValidCron rejects bad expressions', () => {
  assert.throws(() => assertValidCron('not-a-cron'));
  assert.throws(() => assertValidCron('* * *'));
});

test('dynamic query whitelist rejects injection keys', () => {
  assert.throws(() => buildDynamicAssetFilter({ '1=1;--': 'x' }), /unsupported/);
  assert.throws(() => buildDynamicAssetFilter({ hostname: 'ok', evil: 'no' }), /unsupported/);
  assert.throws(() => buildDynamicAssetFilter({ tags: { 'a;drop': '1' } }), /invalid tag key/);
});

test('dynamic query builds safe parameterized filter', () => {
  const filter = buildDynamicAssetFilter({
    technology_type: 'linux',
    environment: 'prod',
    tags: { pci: true }
  });
  assert.match(filter.sql, /technology_type = \$1/);
  assert.match(filter.sql, /environment = \$2/);
  assert.match(filter.sql, /tags @> \$3::jsonb/);
  assert.deepEqual(filter.values, ['linux', 'prod', '{"pci":true}']);
});
