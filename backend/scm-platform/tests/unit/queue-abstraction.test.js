const assert = require('node:assert/strict');
const test = require('node:test');
const { getQueue, enqueueJob, consumeJobs } = require('../../packages/queue');

test('Job Queue - provides robust enqueueJob with priority and singleton key', async () => {
  const job = await enqueueJob('scan-jobs', { scanJobId: 'job-test-123', priority: 10 }, {
    priority: 10,
    singletonKey: 'scan-jobs:job-test-123'
  });

  assert.ok(job);
  assert.ok(job.id);
});

test('Job Queue - getQueue returns a valid dispatcher', async () => {
  const q = await getQueue();
  assert.ok(q);
  assert.ok(typeof q.send === 'function');
});
