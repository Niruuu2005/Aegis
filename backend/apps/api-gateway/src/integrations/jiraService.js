/**
 * Domain 8.8: Jira Service Management Ticket Integration
 * Bi-directional synchronization for compliance drift issues and auto-resolution
 */

import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('api-gateway:jira');

export class JiraService {
  constructor() {
    this.issues = new Map();
    this.findingToIssueMap = new Map();
    this.nextId = 1042;
  }

  /**
   * Creates or updates a Jira issue from a security compliance drift finding
   */
  async syncFindingIssue({ findingId, controlId, title, severity = 'HIGH', assetHostname, riskScore = 8.5 }) {
    if (!findingId || !controlId) {
      throw new ProblemDetailsException({
        status: 400,
        title: 'Validation Error',
        detail: 'findingId and controlId are required for Jira issue synchronization.',
        type: 'https://aegis.defense.gov/errors/validation-error'
      });
    }

    // Check if issue already exists for finding
    if (this.findingToIssueMap.has(findingId)) {
      const existingKey = this.findingToIssueMap.get(findingId);
      const issue = this.issues.get(existingKey);
      issue.updatedAt = new Date().toISOString();
      return issue;
    }

    const issueKey = `SEC-${this.nextId++}`;
    const priority = severity.toUpperCase() === 'CRITICAL' ? 'Highest' :
                     severity.toUpperCase() === 'HIGH' ? 'High' :
                     severity.toUpperCase() === 'MEDIUM' ? 'Medium' : 'Low';

    const slaHours = severity.toUpperCase() === 'CRITICAL' ? 24 :
                     severity.toUpperCase() === 'HIGH' ? 72 : 168;
    const slaDeadline = new Date(Date.now() + slaHours * 3600 * 1000).toISOString();

    const issue = {
      key: issueKey,
      project: 'SEC',
      findingId,
      controlId,
      summary: `[SCM Compliance Drift] ${controlId} violated on ${assetHostname || 'fleet asset'}`,
      description: `AEGIS SCM automated scanner detected policy violation:\nTitle: ${title}\nRisk Score: ${riskScore}\nTarget: ${assetHostname}`,
      status: 'OPEN',
      priority,
      severity,
      slaHours,
      slaDeadline,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      resolution: null
    };

    this.issues.set(issueKey, issue);
    this.findingToIssueMap.set(findingId, issueKey);

    logger.info('Created Jira compliance ticket', {
      key: issueKey,
      findingId,
      controlId,
      priority,
      slaDeadline
    });

    return issue;
  }

  /**
   * Automatically resolves Jira ticket upon verified remediation
   */
  async resolveFindingIssue({ findingId, remediationPlanId, resolution = 'RESOLVED' }) {
    const issueKey = this.findingToIssueMap.get(findingId);
    if (!issueKey) {
      return null;
    }

    const issue = this.issues.get(issueKey);
    if (issue) {
      issue.status = 'DONE';
      issue.resolution = resolution;
      issue.resolvedAt = new Date().toISOString();
      issue.remediationPlanId = remediationPlanId;
      logger.info('Auto-closed Jira ticket after verified remediation', { key: issueKey, findingId });
    }
    return issue;
  }

  /**
   * Gets Jira issue by key or finding ID
   */
  getIssue(keyOrFindingId) {
    if (this.issues.has(keyOrFindingId)) {
      return this.issues.get(keyOrFindingId);
    }
    const key = this.findingToIssueMap.get(keyOrFindingId);
    return key ? this.issues.get(key) : null;
  }

  listIssues({ status } = {}) {
    const all = Array.from(this.issues.values());
    if (status) {
      return all.filter(i => i.status.toUpperCase() === status.toUpperCase());
    }
    return all;
  }
}

export const jiraService = new JiraService();
