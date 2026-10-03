/**
 * Real-Time eBPF / Kernel File Drift Watcher
 * Ingests OS kernel syscall events (openat, write, chmod, unlink) on sensitive
 * configuration perimeters, computes instant diffs, and alerts immediately without
 * waiting for scheduled batch scan cycles.
 * Adheres to SCM Enterprise Specification Domain 5.14.
 */

import * as db from '../db/index.js';
import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('finding-service:kernelDrift');

export const SENSITIVE_CONFIG_PATHS = Object.freeze([
  '/etc/ssh/sshd_config',
  '/etc/ssh/sshd_config.d/',
  '/etc/shadow',
  '/etc/gshadow',
  '/etc/passwd',
  '/etc/group',
  '/etc/sudoers',
  '/etc/sudoers.d/',
  '/etc/pam.d/',
  '/etc/login.defs',
  '/etc/security/pwquality.conf',
  '/etc/sysctl.conf',
  '/etc/sysctl.d/',
  '/etc/audit/auditd.conf',
  '/etc/audit/rules.d/',
  '/etc/hosts.allow',
  '/etc/hosts.deny',
  '/etc/crontab',
  '/etc/cron.d/',
  '/etc/systemd/system/',
  'C:\\Windows\\System32\\drivers\\etc\\hosts',
  'HKLM\\System\\CurrentControlSet\\Control\\Lsa',
  'HKLM\\Software\\Policies\\Microsoft\\Windows\\System'
]);

/**
 * Checks if a file path is within the monitored kernel security perimeter
 */
export function isPathMonitored(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  const normalized = filePath.replace(/\\/g, '/').toLowerCase();
  return SENSITIVE_CONFIG_PATHS.some(p => {
    const normP = p.replace(/\\/g, '/').toLowerCase();
    return normalized === normP || normalized.startsWith(normP);
  });
}

/**
 * Computes structured line-by-line diff between pre-event and post-event file content
 */
export function computeFileDiff(beforeContent = '', afterContent = '') {
  if (!beforeContent && !afterContent) return 'No content recorded';
  if (!beforeContent && afterContent) return `+ File created or replaced (${afterContent.length} bytes)`;
  if (beforeContent && !afterContent) return `- File truncated or deleted (${beforeContent.length} bytes removed)`;

  const beforeLines = beforeContent.split('\n');
  const afterLines = afterContent.split('\n');
  const changes = [];

  const maxLen = Math.max(beforeLines.length, afterLines.length);
  for (let i = 0; i < maxLen; i++) {
    const b = beforeLines[i];
    const a = afterLines[i];
    if (b !== a) {
      if (b !== undefined && a !== undefined) {
        changes.push(`~ Line ${i + 1}: [- "${b}"] [+ "${a}"]`);
      } else if (b !== undefined) {
        changes.push(`- Line ${i + 1}: "${b}"`);
      } else if (a !== undefined) {
        changes.push(`+ Line ${i + 1}: "${a}"`);
      }
    }
  }

  return changes.length > 0 ? changes.slice(0, 20).join('\n') : 'Identical content (metadata change)';
}

/**
 * Determines drift severity based on path criticality and syscall
 */
export function evaluateEventSeverity(filePath, syscall, userId) {
  const normPath = filePath.replace(/\\/g, '/').toLowerCase();
  const normSyscall = (syscall || '').toLowerCase();

  const isUltraCritical = normPath.includes('/etc/shadow') ||
                          normPath.includes('/etc/sudoers') ||
                          normPath.includes('/etc/ssh/sshd_config');

  if (isUltraCritical && ['write', 'chmod', 'unlink', 'rename'].includes(normSyscall)) {
    return 'CRITICAL';
  }

  if (isPathMonitored(filePath)) {
    if (['write', 'chmod', 'unlink', 'rename'].includes(normSyscall)) {
      return 'HIGH';
    }
    return 'MEDIUM';
  }

  return 'LOW';
}

/**
 * Ingests a real-time kernel syscall drift event
 */
export async function processKernelEvent({
  assetId,
  filePath,
  syscall,
  processName,
  processPid,
  userId,
  eventTimestamp = new Date().toISOString(),
  rawEvent = {},
  beforeContent,
  afterContent
}) {
  if (!assetId) {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/validation-error',
      title: 'Validation Error',
      status: 400,
      detail: 'assetId is required'
    });
  }

  if (!filePath || typeof filePath !== 'string') {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/validation-error',
      title: 'Validation Error',
      status: 400,
      detail: 'filePath is required'
    });
  }

  if (!syscall || typeof syscall !== 'string') {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/validation-error',
      title: 'Validation Error',
      status: 400,
      detail: 'syscall (e.g. openat, write, chmod, unlink) is required'
    });
  }

  const isSensitive = isPathMonitored(filePath);
  const severity = evaluateEventSeverity(filePath, syscall, userId);
  const diffSummary = (beforeContent !== undefined || afterContent !== undefined)
    ? computeFileDiff(beforeContent, afterContent)
    : (rawEvent?.diffSummary || `Kernel ${syscall} detected on ${filePath}`);

  const alertTriggered = isSensitive && ['CRITICAL', 'HIGH'].includes(severity);

  const sql = `
    INSERT INTO kernel_drift_events (
      asset_id, file_path, syscall, process_name, process_pid, user_id,
      severity, event_timestamp, diff_summary, raw_event
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *
  `;

  const { rows } = await db.query(sql, [
    assetId,
    filePath,
    syscall.toLowerCase(),
    processName || 'unknown',
    processPid || null,
    userId !== undefined ? parseInt(userId, 10) : null,
    severity,
    eventTimestamp,
    diffSummary,
    JSON.stringify(rawEvent)
  ]);

  const record = rows[0];

  logger.info('Processed real-time kernel drift event', {
    eventId: record.id,
    assetId,
    filePath,
    syscall,
    severity,
    alertTriggered
  });

  return {
    ...record,
    isSensitive,
    alertTriggered
  };
}

/**
 * Lists kernel drift events with pagination
 */
export async function listKernelEvents({
  assetId,
  severity,
  limit = 50,
  offset = 0
} = {}) {
  const conditions = [];
  const params = [];

  if (assetId) {
    params.push(assetId);
    conditions.push(`asset_id = $${params.length}`);
  }
  if (severity) {
    params.push(String(severity).toUpperCase());
    conditions.push(`severity = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const countRes = await db.query(`SELECT COUNT(*)::int as total FROM kernel_drift_events ${whereClause}`, params);
  const total = countRes.rows[0]?.total || 0;

  params.push(limit);
  const limitIdx = params.length;
  params.push(offset);
  const offsetIdx = params.length;

  const dataSql = `
    SELECT * FROM kernel_drift_events
    ${whereClause}
    ORDER BY event_timestamp DESC
    LIMIT $${limitIdx} OFFSET $${offsetIdx}
  `;
  const { rows } = await db.query(dataSql, params);

  return {
    items: rows,
    pagination: {
      total,
      limit: Number(limit),
      offset: Number(offset)
    }
  };
}

/**
 * Retrieves a single kernel drift event by ID
 */
export async function getKernelEventById(id) {
  const { rows } = await db.query('SELECT * FROM kernel_drift_events WHERE id = $1', [id]);
  return rows[0] || null;
}
