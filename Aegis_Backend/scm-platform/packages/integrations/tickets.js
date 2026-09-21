/**
 * Enterprise ITSM Ticketing Integration Adapter
 * Supports bi-directional synchronization with ServiceNow Table API,
 * Jira Service Management API v3, and deterministic lab simulation mode.
 */

const https = require('node:https');
const http = require('node:http');

let labSeq = 1000;

function httpRequest(urlStr, options, postData) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const client = url.protocol === 'https:' ? https : http;

    const req = client.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve({ statusCode: res.statusCode, body: parsed });
          } else {
            const err = new Error(parsed?.error?.message || `HTTP ${res.statusCode}`);
            err.statusCode = res.statusCode;
            err.response = parsed;
            reject(err);
          }
        } catch (_) {
          resolve({ statusCode: res.statusCode, body: data });
        }
      });
    });

    req.on('timeout', () => req.destroy(new Error('ITSM request timed out')));
    req.on('error', reject);

    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

/**
 * Dispatch ticket to ServiceNow Table API
 */
async function createServiceNowIncident({ instanceUrl, username, password, token, findingId, title, summary, severity }) {
  const urgencyMap = { critical: '1', high: '2', medium: '3', low: '4' };
  const payload = {
    short_description: title || `Aegis SCM Finding: ${findingId}`,
    description: summary || `Compliance violation detected by Aegis SCM for finding ${findingId}`,
    urgency: urgencyMap[severity] || '3',
    impact: urgencyMap[severity] || '3',
    category: 'Security',
    correlation_id: findingId
  };

  const authHeader = token
    ? `Bearer ${token}`
    : `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;

  const endpoint = `${instanceUrl.replace(/\/+$/, '')}/api/now/table/incident`;
  const res = await httpRequest(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': authHeader
    },
    timeout: 10000
  }, payload);

  return {
    external_ticket_id: res.body?.result?.number || `INC-${findingId.slice(0, 8)}`,
    sys_id: res.body?.result?.sys_id,
    system: 'servicenow'
  };
}

/**
 * Dispatch ticket to Jira Service Desk REST API
 */
async function createJiraIssue({ host, email, apiToken, projectKey, findingId, title, summary, severity }) {
  const authHeader = `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`;
  const payload = {
    fields: {
      project: { key: projectKey || 'SEC' },
      summary: title || `Aegis SCM Compliance Violation ${findingId}`,
      description: {
        type: 'doc',
        version: 1,
        content: [{
          type: 'paragraph',
          content: [{ type: 'text', text: summary || `Finding ${findingId} flagged for remediation.` }]
        }]
      },
      issuetype: { name: 'Security Task' }
    }
  };

  const endpoint = `${host.replace(/\/+$/, '')}/rest/api/3/issue`;
  const res = await httpRequest(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': authHeader
    },
    timeout: 10000
  }, payload);

  return {
    external_ticket_id: res.body?.key || `JIRA-${findingId.slice(0, 8)}`,
    issue_id: res.body?.id,
    system: 'jira'
  };
}

/**
 * Core Ticket Creation Function with Fallback Simulation
 */
async function createTicket({ client, findingId, title, summary, severity = 'medium' }) {
  let externalId = null;
  let provider = 'simulation';

  // 1. Check for ServiceNow configuration
  if (process.env.SERVICENOW_INSTANCE_URL && (process.env.SERVICENOW_TOKEN || process.env.SERVICENOW_USER)) {
    try {
      const snow = await createServiceNowIncident({
        instanceUrl: process.env.SERVICENOW_INSTANCE_URL,
        username: process.env.SERVICENOW_USER,
        password: process.env.SERVICENOW_PASSWORD,
        token: process.env.SERVICENOW_TOKEN,
        findingId,
        title,
        summary,
        severity
      });
      externalId = snow.external_ticket_id;
      provider = 'servicenow';
    } catch (err) {
      // Fallback on network/auth error
    }
  }

  // 2. Check for Jira configuration
  if (!externalId && process.env.JIRA_HOST && process.env.JIRA_API_TOKEN) {
    try {
      const jira = await createJiraIssue({
        host: process.env.JIRA_HOST,
        email: process.env.JIRA_EMAIL,
        apiToken: process.env.JIRA_API_TOKEN,
        projectKey: process.env.JIRA_PROJECT_KEY,
        findingId,
        title,
        summary,
        severity
      });
      externalId = jira.external_ticket_id;
      provider = 'jira';
    } catch (err) {
      // Fallback on network/auth error
    }
  }

  // 3. Fallback to deterministic enterprise simulation code
  if (!externalId) {
    labSeq += 1;
    externalId = `LAB-${labSeq}`;
  }

  const res = await client.query(
    `INSERT INTO remediation_tasks (
       finding_id, status, external_ticket_id, comments, created_at, updated_at
     ) VALUES ($1, 'open', $2, $3, now(), now())
     RETURNING *`,
    [findingId, externalId, summary || title || `Remediate ${findingId} (Provider: ${provider})`]
  );

  return {
    ...res.rows[0],
    provider
  };
}

/**
 * Bi-directional status sync: poll or webhook to update finding status upon external resolution
 */
async function syncTicketStatus({ client, ticketId, externalStatus }) {
  const isResolved = ['resolved', 'closed', '6', '7', 'done'].includes(String(externalStatus).toLowerCase());
  if (isResolved) {
    await client.query(
      `UPDATE remediation_tasks SET status = 'completed', updated_at = now() WHERE external_ticket_id = $1`,
      [ticketId]
    );
    const taskRes = await client.query(
      `SELECT finding_id FROM remediation_tasks WHERE external_ticket_id = $1`,
      [ticketId]
    );
    if (taskRes.rows[0]?.finding_id) {
      await client.query(
        `UPDATE findings SET status = 'fixed_pending_validation', updated_at = now() WHERE id = $1`,
        [taskRes.rows[0].finding_id]
      );
    }
    return { synced: true, finding_id: taskRes.rows[0]?.finding_id, status: 'fixed_pending_validation' };
  }
  return { synced: false, status: externalStatus };
}

module.exports = {
  createTicket,
  createServiceNowIncident,
  createJiraIssue,
  syncTicketStatus
};
