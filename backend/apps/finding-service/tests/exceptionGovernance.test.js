import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { decideException } from '../src/services/findingService.js';
import * as db from '../src/db/index.js';

describe('Exception Governance & Segregation of Duties (SoD) Tests', () => {
  test('Throws 403 Forbidden ProblemDetailsException when requestor attempts to approve own exception', async () => {
    // Mock pool.query to return a pending exception requested by 'alice_analyst'
    const originalQuery = db.pool.query.bind(db.pool);
    db.pool.query = async (text, params) => {
      if (typeof text === 'string' && text.includes('SELECT * FROM exception_requests WHERE id = $1')) {
        return {
          rows: [{
            id: params[0],
            finding_id: '00000000-0000-0000-0000-000000000001',
            requested_by: 'alice_analyst',
            reason: 'Testing migration window',
            duration_days: 14,
            status: 'PENDING'
          }]
        };
      }
      return { rows: [] };
    };

    try {
      await assert.rejects(
        async () => {
          await decideException({
            exceptionId: '00000000-0000-0000-0000-000000000099',
            approvedBy: 'alice_analyst', // Same user!
            action: 'APPROVED'
          });
        },
        (err) => {
          assert.equal(err.status, 403);
          assert.equal(err.title, 'Segregation of Duties Violation');
          assert.ok(err.detail.includes('cannot approve or reject their own'));
          return true;
        }
      );
    } finally {
      db.pool.query = originalQuery;
    }
  });

  test('Allows an independent reviewer to approve exception request', async () => {
    const originalQuery = db.pool.query.bind(db.pool);
    const executedQueries = [];
    db.pool.query = async (text, params) => {
      executedQueries.push({ text, params });
      if (typeof text === 'string' && text.includes('SELECT * FROM exception_requests WHERE id = $1')) {
        return {
          rows: [{
            id: params[0],
            finding_id: '00000000-0000-0000-0000-000000000001',
            requested_by: 'alice_analyst',
            reason: 'Testing migration window',
            duration_days: 14,
            status: 'PENDING'
          }]
        };
      }
      return { rows: [] };
    };

    try {
      const decision = await decideException({
        exceptionId: '00000000-0000-0000-0000-000000000099',
        approvedBy: 'bob_ciso', // Independent reviewer
        action: 'APPROVED',
        comment: 'Risk accepted for 14-day transition period'
      });

      assert.equal(decision.status, 'APPROVED');
      assert.equal(decision.approvedBy, 'bob_ciso');
      assert.ok(executedQueries.some(q => q.text.includes('INSERT INTO exception_approvals')));
      assert.ok(executedQueries.some(q => q.text.includes("UPDATE findings SET status = 'EXCEPTION_GRANTED'")));
    } finally {
      db.pool.query = originalQuery;
    }
  });
});
