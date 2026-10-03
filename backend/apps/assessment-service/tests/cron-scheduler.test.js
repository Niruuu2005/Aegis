import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { CronScheduler } from '../src/scheduler/cronScheduler.js';
import { runMigrations, close as closeDb } from '../src/db/index.js';
import { createBrokerClient } from '@aegis/messaging';

describe('Domain 4.14: Recurring Cron Scan Schedules Engine', () => {
  let brokerClient;

  before(async () => {
    await runMigrations();
    brokerClient = await createBrokerClient({ inMemoryFallback: true });
  });

  after(async () => {
    if (brokerClient) await brokerClient.close();
    await closeDb();
  });

  test('validateCronExpression correctly validates 5-field expressions', () => {
    assert.equal(CronScheduler.validateCronExpression('0 2 * * *').valid, true);
    assert.equal(CronScheduler.validateCronExpression('*/15 * * * *').valid, true);
    assert.equal(CronScheduler.validateCronExpression('0 0 1,15 * *').valid, true);
    assert.equal(CronScheduler.validateCronExpression('30 4 * * 1-5').valid, true);

    // Invalid formats
    assert.equal(CronScheduler.validateCronExpression('0 2 * *').valid, false); // 4 fields
    assert.equal(CronScheduler.validateCronExpression('0 2 * * * *').valid, false); // 6 fields
    assert.equal(CronScheduler.validateCronExpression('60 2 * * *').valid, false); // minute 60
    assert.equal(CronScheduler.validateCronExpression('0 25 * * *').valid, false); // hour 25
    assert.equal(CronScheduler.validateCronExpression('').valid, false);
  });

  test('calculateNextRun advances correctly into the future', () => {
    const baseDate = new Date('2026-10-03T01:00:00Z');
    
    // Every 15 minutes: next should be 01:15:00
    const next15 = CronScheduler.calculateNextRun('*/15 * * * *', baseDate);
    assert.equal(next15.toISOString(), '2026-10-03T01:15:00.000Z');

    // Daily at 02:00: next should be 02:00:00 today
    const nextDaily = CronScheduler.calculateNextRun('0 2 * * *', baseDate);
    assert.equal(nextDaily.toISOString(), '2026-10-03T02:00:00.000Z');

    // Daily at 00:30: since 01:00 is past 00:30 today, next should be 2026-10-04T00:30:00Z
    const nextPast = CronScheduler.calculateNextRun('30 0 * * *', baseDate);
    assert.equal(nextPast.toISOString(), '2026-10-04T00:30:00.000Z');
  });

  test('createSchedule rejects invalid cron syntax with 400 ProblemDetails', async () => {
    await assert.rejects(async () => {
      await CronScheduler.createSchedule({
        name: 'Invalid Schedule',
        cronExpression: 'bad-cron',
        policyId: '00000000-0000-0000-0000-000000000001'
      });
    }, (err) => {
      assert.equal(err.status, 400);
      assert.match(err.detail, /Cron expression/i);
      return true;
    });
  });

  test('createSchedule successfully creates schedule with computed next_run_at', async () => {
    const policyId = '11111111-1111-1111-1111-111111111111';
    const assetId = '22222222-2222-2222-2222-222222222222';

    const schedule = await CronScheduler.createSchedule({
      name: 'Daily 02:00 UTC Fleet Audit',
      cronExpression: '0 2 * * *',
      policyId,
      assetId,
      networkZone: 'prod-internal',
      enabled: true
    });

    assert.ok(schedule.id);
    assert.equal(schedule.name, 'Daily 02:00 UTC Fleet Audit');
    assert.equal(schedule.cron_expression, '0 2 * * *');
    assert.equal(schedule.network_zone, 'prod-internal');
    assert.equal(schedule.enabled, true);
    assert.ok(schedule.next_run_at);

    // Verify listSchedules includes this schedule
    const list = await CronScheduler.listSchedules({ policyId });
    assert.ok(list.some(s => s.id === schedule.id));

    // Verify getScheduleById
    const fetched = await CronScheduler.getScheduleById(schedule.id);
    assert.equal(fetched.name, 'Daily 02:00 UTC Fleet Audit');

    // Verify updateSchedule
    const updated = await CronScheduler.updateSchedule(schedule.id, {
      cronExpression: '*/30 * * * *',
      name: 'Updated 30min Sweep'
    });
    assert.equal(updated.name, 'Updated 30min Sweep');
    assert.equal(updated.cron_expression, '*/30 * * * *');

    // Clean up
    await CronScheduler.deleteSchedule(schedule.id);
  });

  test('pollDueSchedules dispatches scan jobs for past-due schedules', async () => {
    // Create schedule with next_run_at in the past
    const schedule = await CronScheduler.createSchedule({
      name: 'Immediate Test Due Schedule',
      cronExpression: '*/5 * * * *',
      policyId: '11111111-1111-1111-1111-111111111111',
      assetId: '22222222-2222-2222-2222-222222222222',
      enabled: true
    });

    // Manually force next_run_at to past
    const past = new Date(Date.now() - 60000);
    const { pool } = await import('../src/db/index.js');
    await pool.query('UPDATE scan_schedules SET next_run_at = $1 WHERE id = $2', [past, schedule.id]);

    // Poll due schedules
    const results = await CronScheduler.pollDueSchedules(brokerClient);
    const handled = results.find(r => r.scheduleId === schedule.id);

    assert.ok(handled);
    assert.ok(handled.jobId);
    assert.ok(handled.nextRunAt > new Date());

    // Clean up
    await CronScheduler.deleteSchedule(schedule.id);
  });
});
