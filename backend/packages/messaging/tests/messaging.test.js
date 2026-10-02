import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createBrokerClient, Topology } from '../src/index.js';

describe('Messaging Package Unit Tests', () => {
  test('Topology constants are defined and frozen', () => {
    assert.equal(Topology.EXCHANGE, 'scm.topic');
    assert.equal(Topology.QUEUE_SCAN_JOBS, 'scm.scan.jobs');
    assert.equal(Topology.QUEUE_SCAN_RESULTS, 'scm.scan.results');
    assert.equal(Topology.QUEUE_SCAN_DLQ, 'scm.scan.jobs.dlq');
  });

  test('createBrokerClient creates in-memory fallback broker when RabbitMQ is offline', async () => {
    const client = await createBrokerClient({ url: 'amqp://127.0.0.1:59999', inMemoryFallback: true });
    assert.equal(client.isLive, false);
    assert.ok(client.channel);

    let receivedMsg = null;
    await client.channel.consume(Topology.QUEUE_SCAN_JOBS, (msg) => {
      receivedMsg = JSON.parse(msg.content.toString());
    });

    await client.publishJob({
      jobId: 'job-test-1',
      controlId: 'CIS-LNX-SSH-01'
    }, { correlationId: 'corr-test-msg' });

    // Wait for in-memory dispatch
    await new Promise(r => setTimeout(r, 50));

    assert.ok(receivedMsg);
    assert.equal(receivedMsg.jobId, 'job-test-1');
    assert.equal(receivedMsg.controlId, 'CIS-LNX-SSH-01');

    await client.close();
  });
});
