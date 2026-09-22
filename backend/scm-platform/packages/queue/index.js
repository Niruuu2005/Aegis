/**
 * Aegis SCM — Distributed Job Queue
 * Provides queue abstraction with priority scheduling, deduplication, and retry backoff.
 */

let bossInstance = null;

async function getQueue() {
  if (bossInstance) {
    return bossInstance;
  }

  // Graceful fallback when pg-boss is not installed or initializing
  try {
    const PgBoss = require('pg-boss');
    bossInstance = new PgBoss({
      connectionString: process.env.DATABASE_URL,
      retryLimit: 3,
      retryDelay: 30,
      retryBackoff: true,
      expireInHours: 2,
      deleteAfterDays: 7,
      monitorStateIntervalSeconds: 30
    });
    await bossInstance.start();
    return bossInstance;
  } catch (err) {
    // Keep local unit/demo environments usable, but label the dispatcher as simulated.
    return {
      simulated: true,
      send: async (name, data, opts) => ({
        id: `job-${Date.now()}`,
        name,
        data,
        opts,
        simulated: true
      }),
      work: async (name, opts, handler) => { /* worker loop fallback */ }
    };
  }
}

/**
 * Enqueue a scan or background task with priority and deduplication key
 */
async function enqueueJob(queueName, data, options = {}) {
  const queue = await getQueue();
  if (typeof queue.send === 'function') {
    return queue.send(queueName, data, {
      priority: options.priority || 0,
      singletonKey: options.singletonKey,
      ...options
    });
  }
  return null;
}

/**
 * Consume jobs from queue with concurrency limit
 */
async function consumeJobs(queueName, handler, options = {}) {
  const queue = await getQueue();
  if (typeof queue.work === 'function') {
    return queue.work(queueName, {
      teamSize: options.concurrency || 2,
      teamConcurrency: options.concurrency || 2,
      ...options
    }, handler);
  }
}

module.exports = {
  getQueue,
  enqueueJob,
  consumeJobs
};
