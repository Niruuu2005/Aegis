import React from 'react';
import { ShieldOff } from 'lucide-react';
import Layout from './Layout';
import { useAuth } from '../context/AuthContext';

export default function RequirePermission({ permission, children }) {
  const { hasPermission } = useAuth();

  if (!hasPermission(permission)) {
    return (
      <Layout>
        <div className="px-4 py-16 sm:px-0 flex flex-col items-center justify-center text-center">
          <ShieldOff className="h-12 w-12 text-slate-500 mb-4" />
          <h1 className="text-xl font-semibold text-slate-100 mb-2">Forbidden</h1>
          <p className="text-sm text-slate-400 max-w-md">
            You do not have permission to view this page
            {permission ? ` (${permission})` : ''}.
          </p>
        </div>
      </Layout>
    );
  }

  return children;
}
