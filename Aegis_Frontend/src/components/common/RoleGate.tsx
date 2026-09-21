import React from 'react';
import { ShieldAlert, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface RoleGateProps {
  permission?: string;
  permissions?: string[];
  requireAll?: boolean;
  children: React.ReactNode;
  fallback?: React.ReactNode;
  showNotice?: boolean;
  actionName?: string;
}

export const RoleGate: React.FC<RoleGateProps> = ({
  permission,
  permissions,
  requireAll = false,
  children,
  fallback,
  showNotice = false,
  actionName = 'perform this action',
}) => {
  const { hasPermission, user } = useAuth();

  let hasAccess = true;

  if (permission) {
    hasAccess = hasPermission(permission);
  } else if (permissions && permissions.length > 0) {
    if (requireAll) {
      hasAccess = permissions.every((p) => hasPermission(p));
    } else {
      hasAccess = permissions.some((p) => hasPermission(p));
    }
  }

  if (hasAccess) {
    return <>{children}</>;
  }

  if (fallback) {
    return <>{fallback}</>;
  }

  if (showNotice) {
    return (
      <div className="p-3.5 rounded-lg border border-amber-500/20 bg-amber-500/5 text-amber-300 text-xs flex items-center justify-between gap-3 my-2">
        <div className="flex items-center gap-2 min-w-0">
          <Lock className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="truncate">
            Requires elevated role privileges to {actionName} (Current role: <strong className="font-semibold text-amber-200">{user?.roles?.[0] || 'User'}</strong>).
          </span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase tracking-wider shrink-0">
          Restricted
        </span>
      </div>
    );
  }

  return null;
};
