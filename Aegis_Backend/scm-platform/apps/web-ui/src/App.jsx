import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import RequirePermission from './components/RequirePermission';
import { Login } from './pages/Login';
import Dashboard from './pages/Dashboard';
import Assets from './pages/Assets';
import AssetGroups from './pages/AssetGroups';
import Policies from './pages/Policies';
import Scans from './pages/Scans';
import Findings from './pages/Findings';
import Exceptions from './pages/Exceptions';
import Audit from './pages/Audit';
import Reports from './pages/Reports';

function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      
      <Route path="/" element={
        <ProtectedRoute>
          <RequirePermission permission="finding.read">
            <Dashboard />
          </RequirePermission>
        </ProtectedRoute>
      } />
      
      <Route path="/assets" element={
        <ProtectedRoute>
          <RequirePermission permission="asset.read">
            <Assets />
          </RequirePermission>
        </ProtectedRoute>
      } />

      <Route path="/asset-groups" element={
        <ProtectedRoute>
          <RequirePermission permission="asset.read">
            <AssetGroups />
          </RequirePermission>
        </ProtectedRoute>
      } />

      <Route path="/policies" element={
        <ProtectedRoute>
          <RequirePermission permission="policy.read">
            <Policies />
          </RequirePermission>
        </ProtectedRoute>
      } />

      <Route path="/scans" element={
        <ProtectedRoute>
          <RequirePermission permission="scan.read">
            <Scans />
          </RequirePermission>
        </ProtectedRoute>
      } />

      <Route path="/findings" element={
        <ProtectedRoute>
          <RequirePermission permission="finding.read">
            <Findings />
          </RequirePermission>
        </ProtectedRoute>
      } />

      <Route path="/exceptions" element={
        <ProtectedRoute>
          <RequirePermission permission="exception.read">
            <Exceptions />
          </RequirePermission>
        </ProtectedRoute>
      } />

      <Route path="/audit" element={
        <ProtectedRoute>
          <RequirePermission permission="audit.read">
            <Audit />
          </RequirePermission>
        </ProtectedRoute>
      } />

      <Route path="/reports" element={
        <ProtectedRoute>
          <RequirePermission permission="report.read">
            <Reports />
          </RequirePermission>
        </ProtectedRoute>
      } />
      
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <AppRoutes />
      </Router>
    </AuthProvider>
  );
}

export default App;
