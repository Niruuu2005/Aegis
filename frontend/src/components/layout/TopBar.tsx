/**
 * AEGIS TopBar Component
 * Slim 48px header, breadcrumb + title on left, search center with mono keycap,
 * theme toggle (light/dark/system, 32px ghost) next to admin status, plain text status items.
 */

import React, { useState } from 'react';
import {
  Search,
  Menu,
  SlidersHorizontal,
  RefreshCw,
  Sun,
  Moon,
  Laptop,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useTheme } from '../../context/ThemeContext';
import { Modal } from '../common/Modal';
import * as api from '../../services/api';
import { PageId } from './Sidebar';

interface TopBarProps {
  currentPage: PageId;
  onOpenMobileMenu?: () => void;
  onOpenCommandPalette?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentPage,
  onOpenMobileMenu,
  onOpenCommandPalette,
}) => {
  const { isDemo, toggleDemoMode, apiBaseUrl, setApiUrl, user, switchUser } = useAuth();
  const { showSuccess, showError } = useToast();
  const { theme, cycleTheme } = useTheme();

  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [urlInput, setUrlInput] = useState(apiBaseUrl);
  const [connectionStatus, setConnectionStatus] = useState<{
    tested: boolean;
    ok?: boolean;
    message?: string;
    loading?: boolean;
  }>({ tested: false });

  const pageNames: Record<PageId, string> = {
    dashboard: 'Dashboard',
    assets: 'Assets',
    'asset-groups': 'Asset Groups',
    policies: 'Policies & Baselines',
    scans: 'Scans & Jobs',
    findings: 'Findings & Posture',
    drift: 'Configuration Drift',
    'compliance-matrix': 'Compliance Matrix',
    exceptions: 'Risk Exceptions',
    reports: 'Compliance Reports',
    'audit-log': 'Audit Log',
  };

  const handleTestConnection = async () => {
    setConnectionStatus({ tested: true, loading: true });
    try {
      const res = await api.checkApiHealth();
      setConnectionStatus({
        tested: true,
        ok: res.ok,
        message: res.message,
        loading: false,
      });
      if (res.ok) {
        showSuccess('API Connected', res.message);
      } else {
        showError('API Check', res.message);
      }
    } catch (e: any) {
      setConnectionStatus({
        tested: true,
        ok: false,
        message: e.message,
        loading: false,
      });
      showError('Connection Failed', e.message);
    }
  };

  const handleSaveApiUrl = () => {
    setApiUrl(urlInput);
    setIsConfigOpen(false);
    showSuccess('API Base URL Updated', `Now targeting: ${urlInput}`);
  };

  const themeIcons = {
    light: <Sun className="w-4 h-4 text-fg" />,
    dark: <Moon className="w-4 h-4 text-fg" />,
    system: <Laptop className="w-4 h-4 text-fg" />,
  };

  const themeLabels = {
    light: 'Theme: Light (click to cycle)',
    dark: 'Theme: Dark (click to cycle)',
    system: 'Theme: System OS (click to cycle)',
  };

  return (
    <>
      <header className="h-12 bg-surface/85 backdrop-blur-md border-b border-line px-4 flex items-center justify-between z-20 sticky top-0 transition-colors">
        {/* Left: Mobile Toggle + Breadcrumb & Title */}
        <div className="flex items-center gap-3 min-w-0">
          {onOpenMobileMenu && (
            <button
              onClick={onOpenMobileMenu}
              className="md:hidden p-1.5 rounded-[2px] text-muted hover:text-fg hover:bg-raised"
              title="Open Navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
          )}

          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono text-muted">AEGIS</span>
            <span className="text-line">/</span>
            <span className="font-medium text-fg truncate">
              {pageNames[currentPage]}
            </span>
          </div>
        </div>

        {/* Center: Command Palette Search Bar */}
        <div className="hidden md:flex items-center max-w-xs w-full mx-4">
          <button
            onClick={onOpenCommandPalette}
            className="w-full flex items-center justify-between px-2.5 py-1 rounded-[4px] border border-line bg-raised text-muted hover:text-fg hover:border-line-strong text-xs transition group"
          >
            <div className="flex items-center gap-2 truncate">
              <Search className="w-3 h-3 text-muted group-hover:text-fg" />
              <span className="truncate text-[11px]">Search controls, assets, policies...</span>
            </div>
            <kbd className="px-1.5 py-0.2 text-[10px] font-mono text-muted bg-surface border border-line rounded-[2px] ml-2 shrink-0">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Right: Status Items, Theme Toggle & Config */}
        <div className="flex items-center gap-3 shrink-0 text-xs">
          {/* Mobile search trigger */}
          <button
            onClick={onOpenCommandPalette}
            className="md:hidden p-1.5 text-muted hover:text-fg"
            title="Search (⌘K)"
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          {/* Active Persona / Role Switcher */}
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-[4px] border border-line bg-raised text-fg text-xs font-mono">
            <span className="w-1.5 h-1.5 rounded-[1px] bg-accent shrink-0" />
            <span className="text-muted text-[10px] uppercase font-semibold">ROLE:</span>
            <select
              value={user?.username || 'security.admin'}
              onChange={(e) => switchUser(e.target.value)}
              className="bg-transparent text-fg text-[11px] font-mono focus:outline-none cursor-pointer"
              title="Active RBAC Role (updates sidebar permissions)"
            >
              <option value="security.admin">Security Admin</option>
              <option value="asset.owner">Asset Owner</option>
              <option value="risk.approver">Risk Approver</option>
              <option value="auditor">Auditor</option>
            </select>
          </div>

          {/* Engine Status item */}
          <div className="hidden lg:flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-[1px] bg-ok" />
            <span className="text-[11px] font-mono text-muted">ENGINE: ACTIVE</span>
          </div>

          {/* API Server status item */}
          <button
            onClick={() => setIsConfigOpen(true)}
            className="flex items-center gap-1.5 text-muted hover:text-fg transition group"
            title="Configure API target"
          >
            <span
              className={`w-1.5 h-1.5 rounded-[1px] shrink-0 ${
                isDemo ? 'bg-warning' : 'bg-ok'
              }`}
            />
            <span className="font-mono text-[11px]">
              {isDemo ? 'DEMO' : 'LIVE'}
            </span>
            <SlidersHorizontal className="w-3 h-3 text-muted group-hover:text-fg ml-0.5" />
          </button>

          {/* Theme switcher: 32px ghost button with cycle tooltip */}
          <button
            onClick={cycleTheme}
            className="w-8 h-8 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg flex items-center justify-center transition"
            title={themeLabels[theme]}
            aria-label={themeLabels[theme]}
          >
            {themeIcons[theme]}
          </button>
        </div>
      </header>

      {/* Backend API Configuration Modal */}
      <Modal
        isOpen={isConfigOpen}
        onClose={() => setIsConfigOpen(false)}
        title="API Gateway Configuration"
        description="Configure target backend REST URL or toggle local seeded simulation."
        footer={
          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={connectionStatus.loading}
              className="px-3 py-1.5 text-xs font-medium rounded-[4px] border border-line-strong text-fg hover:bg-raised flex items-center gap-1.5"
            >
              <RefreshCw
                className={`w-3 h-3 ${connectionStatus.loading ? 'animate-spin' : ''}`}
              />
              Test Connection
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsConfigOpen(false)}
                className="px-3 py-1.5 text-xs rounded-[4px] border border-line-strong text-muted hover:text-fg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveApiUrl}
                className="px-3 py-1.5 text-xs rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium"
              >
                Save Changes
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-[0.08em] text-muted mb-1.5">
              Backend REST Base URL
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="http://localhost:8000"
                className="flex-1 bg-raised border border-line-strong rounded-[4px] px-3 py-1.5 text-xs text-fg font-mono focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-line flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-fg">Seeded Lab Simulation</p>
              <p className="text-[11px] text-muted">
                Simulate scan batch execution and compliance telemetry in-browser
              </p>
            </div>
            <button
              type="button"
              onClick={toggleDemoMode}
              className={`px-2.5 py-1 text-xs font-mono rounded-[4px] border transition ${
                isDemo
                  ? 'border-accent text-accent bg-accent-subtle'
                  : 'border-line-strong text-muted hover:text-fg'
              }`}
            >
              {isDemo ? 'ACTIVE' : 'OFFLINE'}
            </button>
          </div>

          {connectionStatus.tested && (
            <div
              className={`p-2.5 rounded-[4px] border text-xs font-mono flex items-center gap-2 ${
                connectionStatus.ok
                  ? 'border-ok text-ok bg-ok-bg'
                  : 'border-critical text-critical bg-critical-bg'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-[1px] ${
                  connectionStatus.ok ? 'bg-ok' : 'bg-critical'
                }`}
              />
              <span>{connectionStatus.message || (connectionStatus.ok ? 'Connected' : 'Error')}</span>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
};
