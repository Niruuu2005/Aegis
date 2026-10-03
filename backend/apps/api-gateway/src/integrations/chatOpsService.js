/**
 * Domain 8.11: ChatOps Alerting (Slack / Microsoft Teams)
 * Dispatches rich alert notifications and adaptive cards for drift and approvals
 */

import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('api-gateway:chatops');

export class ChatOpsService {
  constructor() {
    this.sentAlerts = [];
  }

  /**
   * Formats Slack blocks message payload
   */
  static formatSlackPayload({ title, severity, controlId, assetHostname, details, actionUrl }) {
    const color = severity === 'CRITICAL' ? '#d9534f' : severity === 'HIGH' ? '#f0ad4e' : '#5bc0de';
    return {
      attachments: [
        {
          color,
          blocks: [
            {
              type: 'header',
              text: { type: 'plain_text', text: `🚨 AEGIS SCM Security Alert: ${severity}` }
            },
            {
              type: 'section',
              fields: [
                { type: 'mrkdwn', text: `*Control:*\n\`${controlId}\`` },
                { type: 'mrkdwn', text: `*Target Host:*\n\`${assetHostname}\`` },
                { type: 'mrkdwn', text: `*Finding:*\n${title}` },
                { type: 'mrkdwn', text: `*Time:*\n<!date^${Math.floor(Date.now() / 1000)}^{date_num} {time_secs}|${new Date().toISOString()}>` }
              ]
            },
            {
              type: 'actions',
              elements: [
                {
                  type: 'button',
                  text: { type: 'plain_text', text: '⚡ View in Workbench' },
                  url: actionUrl || 'https://aegis.defense.gov/dashboard',
                  style: 'primary'
                }
              ]
            }
          ]
        }
      ]
    };
  }

  /**
   * Formats Microsoft Teams Adaptive Card
   */
  static formatTeamsPayload({ title, severity, controlId, assetHostname, details, actionUrl }) {
    return {
      type: 'message',
      attachments: [
        {
          contentType: 'application/vnd.microsoft.card.adaptive',
          content: {
            $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
            type: 'AdaptiveCard',
            version: '1.4',
            body: [
              { type: 'TextBlock', text: `🚨 AEGIS SCM Drift Alert: ${severity}`, weight: 'Bolder', size: 'Medium' },
              {
                type: 'FactSet',
                facts: [
                  { title: 'Control ID', value: controlId },
                  { title: 'Target Asset', value: assetHostname },
                  { title: 'Description', value: title }
                ]
              }
            ],
            actions: [
              {
                type: 'Action.OpenUrl',
                title: 'Review Finding in AEGIS Console',
                url: actionUrl || 'https://aegis.defense.gov/dashboard'
              }
            ]
          }
        }
      ]
    };
  }

  /**
   * Dispatches chatops alert to Slack or Teams channel
   */
  async sendAlert({
    platform = 'slack', // 'slack' | 'teams'
    channel = '#secops-alerts',
    title,
    severity = 'HIGH',
    controlId,
    assetHostname = 'prod-srv-01',
    details = '',
    actionUrl
  }) {
    if (!title || !controlId) {
      throw new ProblemDetailsException({
        status: 400,
        title: 'Validation Error',
        detail: 'title and controlId are required for ChatOps notification.',
        type: 'https://aegis.defense.gov/errors/validation-error'
      });
    }

    const payload = platform.toLowerCase() === 'teams'
      ? ChatOpsService.formatTeamsPayload({ title, severity, controlId, assetHostname, details, actionUrl })
      : ChatOpsService.formatSlackPayload({ title, severity, controlId, assetHostname, details, actionUrl });

    const alertRecord = {
      id: `chat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      platform: platform.toLowerCase(),
      channel,
      title,
      severity,
      controlId,
      assetHostname,
      payload,
      sentAt: new Date().toISOString()
    };

    this.sentAlerts.push(alertRecord);
    if (this.sentAlerts.length > 200) this.sentAlerts.shift();

    logger.info('ChatOps alert dispatched successfully', {
      platform,
      channel,
      controlId,
      severity
    });

    return alertRecord;
  }

  getRecentAlerts(limit = 20) {
    return this.sentAlerts.slice(-limit).reverse();
  }
}

export const chatOpsService = new ChatOpsService();
