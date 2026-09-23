/**
 * AEGIS Badge Components
 * Calm, precise, Swiss-editorial: 6px square + plain text colored with
 * --critical / --warning / --ok / --neutral-status. No pill backgrounds.
 * Tech badges: transparent bg, 1px --line-strong border, 3px radius, mono 12px, text --fg.
 */

import React from 'react';
import { Severity, FindingStatus, ScanStatus, PolicyStatus, AssetStatus } from '../../types';

export const SeverityBadge: React.FC<{ severity: Severity; className?: string }> = ({
  severity,
  className = '',
}) => {
  const dotColors: Record<Severity, string> = {
    critical: 'bg-critical',
    high: 'bg-warning',
    medium: 'bg-neutral-status',
    low: 'bg-faint',
  };

  const textColors: Record<Severity, string> = {
    critical: 'text-critical',
    high: 'text-warning',
    medium: 'text-fg',
    low: 'text-muted',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-mono tracking-tight ${textColors[severity]} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-[1px] ${dotColors[severity]} shrink-0`} />
      <span className="uppercase text-[11px] font-medium">{severity}</span>
    </span>
  );
};

export const StatusBadge: React.FC<{
  status: FindingStatus | ScanStatus | PolicyStatus | AssetStatus | string;
  className?: string;
}> = ({ status, className = '' }) => {
  let dotColor = 'bg-neutral-status';
  let textColor = 'text-muted';
  const label = status.replace(/_/g, ' ');

  switch (status) {
    case 'active':
    case 'completed':
    case 'published':
    case 'approved':
    case 'pass':
      dotColor = 'bg-ok';
      textColor = 'text-fg';
      break;
    case 'running':
    case 'generating':
    case 'in_remediation':
      dotColor = 'bg-accent';
      textColor = 'text-fg';
      break;
    case 'open':
    case 'fail':
    case 'failed':
      dotColor = 'bg-critical';
      textColor = 'text-critical';
      break;
    case 'exception':
    case 'pending':
    case 'draft':
    case 'maintenance':
      dotColor = 'bg-warning';
      textColor = 'text-fg';
      break;
    case 'closed':
    case 'archived':
    case 'cancelled':
    case 'decommissioned':
    case 'revoked':
      dotColor = 'bg-faint';
      textColor = 'text-muted';
      break;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-mono ${textColor} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-[1px] ${dotColor} shrink-0`} />
      <span className="capitalize text-[11px]">{label}</span>
    </span>
  );
};

export const TechBadge: React.FC<{ tech: string; className?: string }> = ({ tech, className = '' }) => {
  const displayNames: Record<string, string> = {
    kubernetes: 'Kubernetes',
    linux_ubuntu: 'Ubuntu Linux',
    linux_rhel: 'RHEL',
    windows_server: 'Windows Server',
    postgres_db: 'PostgreSQL',
    nginx_webserver: 'NGINX',
    aws_account: 'AWS',
    gcp_project: 'GCP',
    docker_host: 'Docker',
  };

  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded-[3px] text-[12px] font-mono bg-transparent text-fg border border-line-strong ${className}`}
    >
      {displayNames[tech] || tech}
    </span>
  );
};

export const Badge: React.FC<{
  children: React.ReactNode;
  variant?: 'critical' | 'high' | 'medium' | 'low' | 'info' | 'success' | 'warning' | string;
  className?: string;
}> = ({ children, variant = 'info', className = '' }) => {
  let color = 'bg-raised text-muted border-line';
  if (variant === 'critical') color = 'bg-critical-bg text-critical border-critical/25';
  else if (variant === 'high' || variant === 'warning') color = 'bg-warning-bg text-warning border-warning/25';
  else if (variant === 'medium') color = 'bg-accent-subtle text-accent border-accent/25';
  else if (variant === 'low' || variant === 'info') color = 'bg-raised text-muted border-line';
  else if (variant === 'success' || variant === 'ok') color = 'bg-ok-bg text-ok border-ok/25';

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono uppercase tracking-wider border font-medium ${color} ${className}`}
    >
      {children}
    </span>
  );
};

