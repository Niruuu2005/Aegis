import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
  Shield, 
  LogOut, 
  LayoutDashboard, 
  Server, 
  Users, 
  FileText, 
  Activity, 
  AlertTriangle, 
  CheckSquare, 
  User,
  Menu,
  X,
  ClipboardList,
  BarChart3
} from 'lucide-react';

export default function Layout({ children }) {
  const { user, logout, hasPermission } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard, permission: 'finding.read' },
    { name: 'Assets', path: '/assets', icon: Server, permission: 'asset.read' },
    { name: 'Asset Groups', path: '/asset-groups', icon: Users, permission: 'asset.read' },
    { name: 'Policies', path: '/policies', icon: FileText, permission: 'policy.read' },
    { name: 'Scans', path: '/scans', icon: Activity, permission: 'scan.read' },
    { name: 'Findings', path: '/findings', icon: AlertTriangle, permission: 'finding.read' },
    { name: 'Exceptions', path: '/exceptions', icon: CheckSquare, permission: 'exception.read' },
    { name: 'Audit', path: '/audit', icon: ClipboardList, permission: 'audit.read' },
    { name: 'Reports', path: '/reports', icon: BarChart3, permission: 'report.read' },
  ].filter((item) => hasPermission(item.permission));

  const closeMobile = () => setMobileOpen(false);

  const sidebar = (
    <>
      <div className="h-16 flex items-center px-6 border-b border-slate-800/50">
        <Shield className="w-6 h-6 text-emerald-400 mr-3 animate-pulse" />
        <span className="text-xl font-bold bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
          Aegis SCM
        </span>
      </div>
      
      <nav className="flex-1 py-6 flex flex-col gap-1.5 px-4 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path || (item.path !== '/' && location.pathname.startsWith(item.path));
          return (
            <Link
              key={item.name}
              to={item.path}
              onClick={closeMobile}
              className={`flex items-center px-4 py-3 rounded-xl transition-all duration-300 border ${
                isActive
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.15)] font-semibold'
                  : 'border-transparent hover:bg-slate-800/50 hover:text-slate-100'
              }`}
            >
              <Icon className={`w-5 h-5 mr-3 ${isActive ? 'text-emerald-400' : 'text-slate-400'}`} />
              <span className="text-sm">{item.name}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/50 bg-slate-900/40">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center min-w-0">
            <div className="w-9 h-9 bg-slate-800 rounded-lg flex items-center justify-center border border-slate-700 shadow-inner flex-shrink-0">
              <User className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="ml-3 min-w-0">
              <p className="text-xs font-semibold text-slate-200 truncate">
                {user?.display_name || user?.username || 'SCM User'}
              </p>
              <p className="text-[10px] text-slate-500 truncate capitalize">
                {user?.roles?.[0] || 'Auditor'}
              </p>
            </div>
          </div>
          
          <button
            onClick={logout}
            className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-all duration-300 flex-shrink-0"
            title="Logout"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex h-screen bg-slate-950 font-sans text-slate-300 overflow-hidden relative">
      <div className="absolute top-[-20%] right-[-10%] w-[50%] h-[50%] bg-emerald-500/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-20%] left-[-10%] w-[50%] h-[50%] bg-cyan-500/10 rounded-full blur-[120px] pointer-events-none" />
      
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:flex-col w-64 h-screen bg-slate-900/60 backdrop-blur-xl border-r border-slate-800/50 shadow-2xl relative z-20">
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/60" onClick={closeMobile} aria-hidden="true" />
          <aside className="absolute left-0 top-0 h-full w-64 bg-slate-900 border-r border-slate-800/50 flex flex-col shadow-2xl z-50">
            <button
              type="button"
              onClick={closeMobile}
              className="absolute top-4 right-4 p-1 text-slate-400 hover:text-slate-100"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden relative z-10">
        {/* Mobile top bar */}
        <div className="md:hidden h-14 flex items-center gap-3 px-4 border-b border-slate-800/50 bg-slate-900/80 backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800/60"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center">
            <Shield className="w-5 h-5 text-emerald-400 mr-2" />
            <span className="text-base font-bold bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
              Aegis SCM
            </span>
          </div>
        </div>

        <main className="flex-1 overflow-y-auto p-4 sm:p-8">
          <div className="max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
