/**
 * AEGIS Enterprise Navigation Sidebar
 * Swiss editorial / Linear aesthetic: 220px width, --surface background, 1px --line border,
 * 2px --accent indicator for active items, --fg text, --accent-subtle bg, and plain mono badges in --muted.
 */

import React from 'react';
import {
  LayoutDashboard,
  Server,
  Boxes,
  ShieldCheck,
  Radar,
  AlertOctagon,
  FileCheck2,
  FileText,
  History,
  LogOut,
  X,
  Lock,
  Activity,
  Layers,
  Wrench,
  Network,
  GitCommit,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export type PageId =
  | 'dashboard'
  | 'assets'
  | 'asset-groups'
  | 'policies'
  | 'scans'
  | 'findings'
  | 'drift'
  | 'remediations'
  | 'mesh-topology'
  | 'tracing'
  | 'compliance-matrix'
  | 'exceptions'
  | 'reports'
  | 'audit-log';

interface SidebarProps {
  currentPage: PageId;
  onSelectPage: (page: PageId) => void;
  isOpen?: boolean;
  onClose?: () => void;
}

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
  badge?: string;
  badgeType?: 'live' | 'critical' | 'normal';
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onSelectPage,
  isOpen = false,
  onClose,
}) => {
  const { user, hasPermission, logout, switchUser } = useAuth();

  const navItems: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      id: 'assets',
      label: 'Assets',
      icon: Server,
      permission: 'asset.read',
      badge: '12',
    },
    {
      id: 'asset-groups',
      label: 'Asset Groups',
      icon: Boxes,
      permission: 'asset.read',
    },
    {
      id: 'policies',
      label: 'Policies & Baselines',
      icon: ShieldCheck,
      permission: 'policy.read',
      badge: 'CIS',
    },
    {
      id: 'scans',
      label: 'Scans & Jobs',
      icon: Radar,
      permission: 'scan.read',
      badge: 'LIVE',
      badgeType: 'live',
    },
    {
      id: 'findings',
      label: 'Findings & Posture',
      icon: AlertOctagon,
      permission: 'finding.read',
      badge: '18',
      badgeType: 'critical',
    },
    {
      id: 'drift',
      label: 'Configuration Drift',
      icon: Activity,
      permission: 'asset.read',
      badge: 'ACTIVE',
      badgeType: 'live',
    },
    {
      id: 'remediations',
      label: 'Remediations & Rollback',
      icon: Wrench,
      permission: 'finding.read',
      badge: 'AUTO',
      badgeType: 'live',
    },
    {
      id: 'mesh-topology',
      label: 'Service Mesh (mTLS)',
      icon: Network,
      permission: 'asset.read',
      badge: 'STRICT',
      badgeType: 'live',
    },
    {
      id: 'tracing',
      label: 'Distributed Tracing',
      icon: GitCommit,
      permission: 'audit.read',
      badge: 'OTLP',
    },
    {
      id: 'compliance-matrix',
      label: 'Compliance Matrix',
      icon: Layers,
      permission: 'policy.read',
      badge: 'CIS/NIST',
    },
    {
      id: 'exceptions',
      label: 'Risk Exceptions',
      icon: FileCheck2,
      permission: 'exception.read',
      badge: '2',
    },
    {
      id: 'reports',
      label: 'Compliance Reports',
      icon: FileText,
      permission: 'report.read',
    },
    {
      id: 'audit-log',
      label: 'Audit Log',
      icon: History,
      permission: 'audit.read',
    },
  ];

  const visibleNavItems = navItems.filter((item) => {
    if (!item.permission) return true;
    return hasPermission(item.permission);
  });

  const handleItemClick = (id: PageId) => {
    onSelectPage(id);
    if (onClose) onClose();
  };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-[var(--overlay-bg)] z-30 md:hidden transition-opacity"
        />
      )}

      <aside
        id="aegis-sidebar"
        className={`fixed inset-y-0 left-0 z-40 w-[220px] bg-surface text-fg border-r border-line flex flex-col shrink-0 select-none h-screen transform transition-transform duration-120 md:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header - 48px slim */}
        <div className="h-12 px-4 border-b border-line flex items-center justify-between bg-surface">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 bg-accent rounded-[1px] shrink-0" />
            <span className="font-mono text-xs font-semibold tracking-wider text-fg">
              AEGIS
            </span>
            <span className="font-mono text-[10px] text-muted tracking-tight">
              / SCM
            </span>
          </div>

          {onClose && (
            <button
              onClick={onClose}
              className="md:hidden p-1 rounded-[2px] text-muted hover:text-fg hover:bg-raised"
              title="Close menu"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Section Label & Navigation Links */}
        <div className="flex-1 overflow-y-auto py-3 space-y-0.5">
          <div className="px-4 pb-2 pt-1 flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-[0.08em] font-medium text-muted">
              SECTIONS
            </span>
            <span className="text-[10px] font-mono text-accent">
              {visibleNavItems.length}/{navItems.length} ACTIVE
            </span>
          </div>

          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentPage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleItemClick(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-1.5 text-xs transition-colors group border-l-2 text-left ${
                  isActive
                    ? 'border-accent text-fg font-medium bg-accent-subtle'
                    : 'border-transparent text-muted hover:text-fg hover:bg-raised'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-accent' : 'text-muted group-hover:text-fg'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </div>

                {item.badge && (
                  <span
                    className={`text-[11px] font-mono tabular-nums shrink-0 ml-1.5 ${
                      item.badgeType === 'live'
                        ? 'text-ok flex items-center gap-1'
                        : item.badgeType === 'critical'
                        ? 'text-critical'
                        : 'text-muted'
                    }`}
                  >
                    {item.badgeType === 'live' && (
                      <span className="w-1.5 h-1.5 rounded-[1px] bg-ok" />
                    )}
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          {navItems.length > visibleNavItems.length && (
            <div className="mx-3.5 mt-3 pt-2.5 border-t border-line">
              <div className="flex items-center justify-between text-[10px] font-mono text-muted mb-1">
                <span>RESTRICTED ({navItems.length - visibleNavItems.length})</span>
                <Lock className="w-3 h-3 text-muted shrink-0" />
              </div>
              <p className="text-[10px] text-muted leading-tight">
                Policy limits access for {user?.roles?.[0] || 'active role'}.
              </p>
            </div>
          )}
        </div>

        {/* Compact Persona Switcher */}
        <div className="px-3.5 py-2.5 border-t border-line bg-surface">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-muted">
              ACTIVE ROLE
            </span>
            <span className="text-[10px] font-mono text-accent">RBAC</span>
          </div>
          <select
            value={user?.username || 'security.admin'}
            onChange={(e) => switchUser(e.target.value)}
            className="w-full bg-raised border border-line-strong text-fg text-[11px] font-mono rounded-[4px] px-2 py-1 focus:outline-none focus:border-accent cursor-pointer"
          >
            <option value="security.admin">Security Admin (Full Access)</option>
            <option value="asset.owner">Asset Owner (Infra & Drift)</option>
            <option value="risk.approver">Risk Approver (Governance)</option>
            <option value="auditor">Auditor (Compliance & Attestation)</option>
          </select>
        </div>

        {/* User Footer - slim and precise */}
        <div className="h-12 px-3.5 border-t border-line bg-surface flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-5 h-5 rounded-[2px] bg-raised border border-line flex items-center justify-center font-mono text-[10px] text-fg shrink-0">
              {user?.display_name?.charAt(0) || 'U'}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-fg truncate leading-tight">
                {user?.display_name || user?.username}
              </p>
              <p className="text-[10px] text-muted truncate font-mono">
                {user?.roles?.[0] || 'User'}
              </p>
            </div>
          </div>
          <button
            onClick={logout}
            title="Log out"
            className="p-1 text-muted hover:text-fg hover:bg-raised rounded-[2px] transition"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>
    </>
  );
};
