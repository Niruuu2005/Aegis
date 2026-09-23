/**
 * Command Palette (Quick Action Search modal)
 * Linear / Alfred style: Ctrl+K / Cmd+K
 * Completely converted to semantic design tokens.
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Server,
  Boxes,
  ShieldCheck,
  Radar,
  AlertOctagon,
  FileCheck2,
  FileText,
  History,
  LayoutDashboard,
  Terminal,
  Play,
  ArrowRight,
  X,
  Activity,
  Layers,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PageId } from '../layout/Sidebar';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPage: (page: PageId) => void;
}

interface CommandItem {
  id: string;
  category: 'Navigation' | 'Quick Actions' | 'Infrastructure' | 'Policies';
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
  badge?: string;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onSelectPage,
}) => {
  const { switchUser } = useAuth();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
      setSelectedIndex(0);
    }
  }, [isOpen]);

  const commands: CommandItem[] = useMemo(() => {
    return [
      // Navigation
      {
        id: 'nav-dashboard',
        category: 'Navigation',
        title: 'Go to Security Posture Dashboard',
        subtitle: 'Overview of compliance score, active findings, and key KPIs',
        icon: LayoutDashboard,
        action: () => onSelectPage('dashboard'),
      },
      {
        id: 'nav-assets',
        category: 'Navigation',
        title: 'Go to Asset Inventory',
        subtitle: 'Inspect hosts, database instances, and Kubernetes clusters',
        icon: Server,
        action: () => onSelectPage('assets'),
      },
      {
        id: 'nav-asset-groups',
        category: 'Navigation',
        title: 'Go to Asset Groups',
        subtitle: 'Define logical scopes, environments, and asset tags',
        icon: Boxes,
        action: () => onSelectPage('asset-groups'),
      },
      {
        id: 'nav-policies',
        category: 'Navigation',
        title: 'Go to Policies & Baselines',
        subtitle: 'Manage CIS Kubernetes, PostgreSQL, and OS configuration controls',
        icon: ShieldCheck,
        action: () => onSelectPage('policies'),
      },
      {
        id: 'nav-scans',
        category: 'Navigation',
        title: 'Go to Scans & Batch Jobs',
        subtitle: 'Trigger ad-hoc assessments and view scheduled scan telemetry',
        icon: Radar,
        action: () => onSelectPage('scans'),
      },
      {
        id: 'nav-findings',
        category: 'Navigation',
        title: 'Go to Findings & Discrepancies',
        subtitle: 'Triage failed compliance rules, remediate drift, request exceptions',
        icon: AlertOctagon,
        action: () => onSelectPage('findings'),
      },
      {
        id: 'nav-drift',
        category: 'Navigation',
        title: 'Go to Configuration Drift Monitoring',
        subtitle: 'Real-time baseline drift detection, drift velocity, and state diffs',
        icon: Activity,
        action: () => onSelectPage('drift'),
      },
      {
        id: 'nav-compliance-matrix',
        category: 'Navigation',
        title: 'Go to Multi-Framework Compliance Matrix',
        subtitle: 'ARCON-grade crosswalk across CIS, NIST SP 800-53, PCI-DSS, ISO 27001',
        icon: Layers,
        action: () => onSelectPage('compliance-matrix'),
      },
      {
        id: 'nav-exceptions',
        category: 'Navigation',
        title: 'Go to Risk Exceptions',
        subtitle: 'Review accepted operational risks and temporary variances',
        icon: FileCheck2,
        action: () => onSelectPage('exceptions'),
      },
      {
        id: 'nav-reports',
        category: 'Navigation',
        title: 'Go to Compliance Reports',
        subtitle: 'Generate SOC 2, PCI-DSS, and ISO 27001 attestation summaries',
        icon: FileText,
        action: () => onSelectPage('reports'),
      },
      {
        id: 'nav-audit-log',
        category: 'Navigation',
        title: 'Go to Audit Log',
        subtitle: 'Inspect immutable timeline of administrative configuration changes',
        icon: History,
        action: () => onSelectPage('audit-log'),
      },

      // Quick Actions
      {
        id: 'action-new-scan',
        category: 'Quick Actions',
        title: 'Trigger Scan Batch',
        subtitle: 'Run compliance audit immediately across all targeted environments',
        icon: Play,
        action: () => onSelectPage('scans'),
      },
      {
        id: 'action-export-report',
        category: 'Quick Actions',
        title: 'Generate SOC 2 Attestation Report',
        subtitle: 'Compile evidence brief for external auditors',
        icon: FileText,
        action: () => onSelectPage('reports'),
      },
      {
        id: 'action-role-admin',
        category: 'Quick Actions',
        title: 'Switch to Security Admin Persona',
        subtitle: 'Full access to all 9 operational and administrative modules',
        icon: Terminal,
        action: () => switchUser('security.admin'),
      },
      {
        id: 'action-role-owner',
        category: 'Quick Actions',
        title: 'Switch to Asset Owner Persona',
        subtitle: 'Infrastructure lead: Assets, Groups, Findings & Waivers (5 modules)',
        icon: Terminal,
        action: () => switchUser('asset.owner'),
      },
      {
        id: 'action-role-approver',
        category: 'Quick Actions',
        title: 'Switch to Risk Approver Persona',
        subtitle: 'Governance & waivers: Policies, Findings, Exceptions & Reports (5 modules)',
        icon: Terminal,
        action: () => switchUser('risk.approver'),
      },
      {
        id: 'action-role-auditor',
        category: 'Quick Actions',
        title: 'Switch to Auditor Persona',
        subtitle: 'Compliance & audit: Policies, Findings, Reports & Audit Log (6 modules)',
        icon: Terminal,
        action: () => switchUser('auditor'),
      },

      // Infrastructure direct jump
      {
        id: 'infra-k8s-prod',
        category: 'Infrastructure',
        title: 'k8s-prod-cluster-01',
        subtitle: 'Production Kubernetes Cluster (10.0.12.5)',
        icon: Server,
        badge: 'Critical Tier',
        action: () => onSelectPage('assets'),
      },
      {
        id: 'infra-db-pg',
        category: 'Infrastructure',
        title: 'db-prod-pg-primary',
        subtitle: 'Production PostgreSQL Cluster (10.0.24.18)',
        icon: Server,
        badge: 'High Criticality',
        action: () => onSelectPage('assets'),
      },
      {
        id: 'infra-aws-prod',
        category: 'Infrastructure',
        title: 'aws-sec-hub-prod-01',
        subtitle: 'Amazon Web Services Cloud Ingress (Account 9428104821)',
        icon: Server,
        action: () => onSelectPage('assets'),
      },

      // Policies
      {
        id: 'pol-cis-k8s',
        category: 'Policies',
        title: 'CIS Kubernetes Benchmark v1.8.0',
        subtitle: 'API Server, Kubelet, etcd encryption & RBAC hardening',
        icon: ShieldCheck,
        badge: 'Active Policy',
        action: () => onSelectPage('policies'),
      },
      {
        id: 'pol-pg-15',
        category: 'Policies',
        title: 'PostgreSQL 15 Enterprise Hardening',
        subtitle: 'SSL/TLS enforcement, connection logging, superuser audits',
        icon: ShieldCheck,
        badge: 'Active Policy',
        action: () => onSelectPage('policies'),
      },
    ];
  }, [onSelectPage, switchUser]);

  const filteredCommands = useMemo(() => {
    if (!query.trim()) return commands;
    const lower = query.toLowerCase();
    return commands.filter(
      (c) =>
        c.title.toLowerCase().includes(lower) ||
        c.subtitle?.toLowerCase().includes(lower) ||
        c.category.toLowerCase().includes(lower) ||
        c.badge?.toLowerCase().includes(lower)
    );
  }, [commands, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % filteredCommands.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredCommands[selectedIndex]) {
          filteredCommands[selectedIndex].action();
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, filteredCommands, selectedIndex]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-[var(--overlay-bg)] backdrop-blur-xs transition-opacity"
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-xl rounded-xl bg-surface-elevated border border-line-strong shadow-2xl overflow-hidden flex flex-col max-h-[80vh] z-10 animate-in fade-in duration-150">
        {/* Search Input Bar */}
        <div className="flex items-center px-4 py-3.5 border-b border-line gap-3 bg-surface-elevated">
          <Search className="w-4 h-4 text-accent shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search commands, assets, policies, or jump to page..."
            className="flex-1 bg-transparent text-xs text-fg placeholder-faint focus:outline-none"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="p-1 rounded-[2px] text-muted hover:text-fg"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-muted bg-surface rounded-[2px] border border-line">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="overflow-y-auto p-1.5 space-y-0.5 bg-raised">
          {filteredCommands.length === 0 ? (
            <div className="py-12 text-center text-xs font-mono text-muted">
              No matching commands or assets found for "{query}".
            </div>
          ) : (
            filteredCommands.map((item, index) => {
              const Icon = item.icon;
              const isSelected = index === selectedIndex;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`flex items-center justify-between px-3 py-2 rounded-[2px] cursor-pointer transition text-xs border-l-2 ${
                    isSelected
                      ? 'bg-pressed border-accent text-fg'
                      : 'border-transparent text-muted hover:text-fg hover:bg-surface'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-6 h-6 rounded-[2px] flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-surface text-accent'
                          : 'bg-surface text-muted'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium truncate text-fg">{item.title}</span>
                        {item.badge && (
                          <span className="text-[10px] font-mono text-muted">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      {item.subtitle && (
                        <p className="text-[11px] truncate text-muted">
                          {item.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-2 font-mono text-[10px]">
                    <span className="uppercase text-muted">
                      {item.category}
                    </span>
                    <ArrowRight
                      className={`w-3 h-3 transition-transform ${
                        isSelected ? 'translate-x-0.5 text-accent' : 'text-muted'
                      }`}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer info bar */}
        <div className="px-4 py-2 bg-surface border-t border-line flex items-center justify-between text-[11px] text-muted font-mono">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="px-1 py-0.2 rounded-[2px] bg-raised border border-line text-[10px]">
                ↑
              </kbd>{' '}
              <kbd className="px-1 py-0.2 rounded-[2px] bg-raised border border-line text-[10px]">
                ↓
              </kbd>{' '}
              Navigate
            </span>
            <span>
              <kbd className="px-1.5 py-0.2 rounded-[2px] bg-raised border border-line text-[10px]">
                ↵
              </kbd>{' '}
              Select
            </span>
          </div>
          <span className="text-accent">
            AEGIS_CLI
          </span>
        </div>
      </div>
    </div>
  );
};
