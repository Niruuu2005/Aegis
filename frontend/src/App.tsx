/**
 * AEGIS - Security Configuration Management (SCM) Application
 * Main layout, authentication routing, and page switching
 */

import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import { Sidebar, PageId } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { LoginPage } from './components/pages/LoginPage';
import { DashboardPage } from './components/pages/DashboardPage';
import { AssetsPage } from './components/pages/AssetsPage';
import { AssetGroupsPage } from './components/pages/AssetGroupsPage';
import { PoliciesPage } from './components/pages/PoliciesPage';
import { ScansPage } from './components/pages/ScansPage';
import { FindingsPage } from './components/pages/FindingsPage';
import { DriftMonitoringPage } from './components/pages/DriftMonitoringPage';
import { ComplianceMatrixPage } from './components/pages/ComplianceMatrixPage';
import { ExceptionsPage } from './components/pages/ExceptionsPage';
import { ReportsPage } from './components/pages/ReportsPage';
import { AuditLogPage } from './components/pages/AuditLogPage';
import { RemediationsPage } from './components/pages/RemediationsPage';
import { MeshTopologyPage } from './components/pages/MeshTopologyPage';
import { TracingPage } from './components/pages/TracingPage';
import { CommandPalette } from './components/common/CommandPalette';
import { ArrowLeft } from 'lucide-react';

const pagePermissions: Record<PageId, string[]> = {
  dashboard: [],
  assets: ['asset.read'],
  'asset-groups': ['asset.read'],
  policies: ['policy.read'],
  scans: ['scan.read'],
  findings: ['finding.read'],
  drift: ['asset.read', 'finding.read'],
  remediations: ['finding.read'],
  'mesh-topology': ['asset.read'],
  tracing: ['audit.read'],
  'compliance-matrix': ['report.read', 'policy.read'],
  exceptions: ['exception.read'],
  reports: ['report.read'],
  'audit-log': ['audit.read'],
};

const MainApp: React.FC = () => {
  const { user, loading, hasAnyPermission, switchRole } = useAuth();
  const [currentPage, setCurrentPage] = useState<PageId>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // Global Ctrl+K / Cmd+K listener
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // When active persona/role changes, if currentPage is not permitted, smoothly fallback to dashboard
  React.useEffect(() => {
    if (user && pagePermissions[currentPage]?.length > 0 && !hasAnyPermission(pagePermissions[currentPage])) {
      setCurrentPage('dashboard');
    }
  }, [user, currentPage, hasAnyPermission]);

  if (loading) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center text-muted">
        <div className="flex flex-col items-center gap-3">
          <div className="w-5 h-5 border border-accent border-t-transparent rounded-[2px] animate-spin" />
          <span className="text-xs font-mono text-muted">INITIALIZING AEGIS CONTEXT...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const allowed =
    pagePermissions[currentPage].length === 0 ||
    hasAnyPermission(pagePermissions[currentPage]);

  const renderPage = () => {
    if (!allowed) {
      return (
        <div className="p-6 max-w-lg mx-auto my-16 bg-surface rounded-[4px] border border-line space-y-4">
          <div className="flex items-center gap-2.5 text-critical">
            <span className="w-2 h-2 rounded-[1px] bg-critical" />
            <span className="text-[11px] font-mono uppercase tracking-[0.08em] font-semibold text-muted">
              RBAC AUTHORIZATION ERROR
            </span>
          </div>
          <h3 className="text-sm font-semibold text-fg">
            Access Restricted by Active Policy
          </h3>
          <p className="text-xs text-muted leading-relaxed">
            Your active role (<span className="text-fg font-mono">{user.roles[0]}</span>) lacks the required permissions ({pagePermissions[currentPage].join(', ')}) to view this section.
          </p>
          <div className="flex items-center gap-2 pt-2 border-t border-line">
            <button
              onClick={() => setCurrentPage('dashboard')}
              className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-transparent text-fg hover:bg-raised text-xs font-medium flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Return to Dashboard
            </button>
            <button
              onClick={() => switchRole('Security Admin')}
              className="px-3 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium"
            >
              Switch to Security Admin
            </button>
          </div>
        </div>
      );
    }

    switch (currentPage) {
      case 'dashboard':
        return <DashboardPage onNavigate={(p) => setCurrentPage(p)} />;
      case 'assets':
        return <AssetsPage />;
      case 'asset-groups':
        return <AssetGroupsPage />;
      case 'policies':
        return <PoliciesPage />;
      case 'scans':
        return <ScansPage />;
      case 'findings':
        return <FindingsPage />;
      case 'drift':
        return <DriftMonitoringPage />;
      case 'remediations':
        return <RemediationsPage />;
      case 'mesh-topology':
        return <MeshTopologyPage />;
      case 'tracing':
        return <TracingPage />;
      case 'compliance-matrix':
        return <ComplianceMatrixPage />;
      case 'exceptions':
        return <ExceptionsPage />;
      case 'reports':
        return <ReportsPage />;
      case 'audit-log':
        return <AuditLogPage />;
      default:
        return <DashboardPage onNavigate={(p) => setCurrentPage(p)} />;
    }
  };

  return (
    <div className="flex min-h-screen bg-bg text-fg">
      {/* Fixed Left Navigation Sidebar */}
      <Sidebar
        currentPage={currentPage}
        onSelectPage={(p) => setCurrentPage(p)}
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 md:pl-[220px]">
        <TopBar
          currentPage={currentPage}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        />
        <main className="flex-1 overflow-y-auto pb-12">{renderPage()}</main>
      </div>

      {/* Global Quick Jump / Command Palette */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onSelectPage={(p) => {
          setCurrentPage(p);
          setIsCommandPaletteOpen(false);
        }}
      />
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <MainApp />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
