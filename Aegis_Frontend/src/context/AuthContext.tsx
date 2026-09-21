/**
 * AEGIS Authentication Context
 * Manages active session, role-based permissions, API configuration, and user switching
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User, MfaChallenge, AuthResponse } from '../types';
import * as api from '../services/api';
import { SEEDED_USERS } from '../services/seedData';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  loading: boolean;
  mfaChallenge: MfaChallenge | null;
  apiBaseUrl: string;
  isDemo: boolean;
  login: (username: string, password: string) => Promise<{ mfaRequired: boolean }>;
  verifyMfa: (code: string) => Promise<void>;
  cancelMfa: () => void;
  logout: () => void;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  hasAllPermissions: (permissions: string[]) => boolean;
  setApiUrl: (url: string) => void;
  toggleDemoMode: (enabled?: boolean) => void;
  switchUser: (username: string) => void;
  switchRole: (roleOrUsername: string) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(api.getStoredToken());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [mfaChallenge, setMfaChallenge] = useState<MfaChallenge | null>(null);
  const [apiBaseUrl, setApiBaseUrlState] = useState<string>(api.getApiBaseUrl());
  const [isDemo, setIsDemo] = useState<boolean>(api.isDemoMode());

  // Handle unauthorized events globally
  useEffect(() => {
    api.registerUnauthorizedHandler(() => {
      setUser(null);
      setToken(null);
      setMfaChallenge(null);
    });
  }, []);

  // Restore session on mount
  useEffect(() => {
    const storedToken = api.getStoredToken();
    const storedUserStr = localStorage.getItem('aegis_user_profile');
    if (storedToken && storedUserStr) {
      try {
        const parsed = JSON.parse(storedUserStr);
        // Refresh with latest permissions from SEEDED_USERS if available
        if (parsed.username && SEEDED_USERS[parsed.username]) {
          const fresh = SEEDED_USERS[parsed.username];
          setUser(fresh);
          localStorage.setItem('aegis_user_profile', JSON.stringify(fresh));
        } else {
          setUser(parsed);
        }
        setToken(storedToken);
      } catch (e) {
        api.clearStoredToken();
        localStorage.removeItem('aegis_user_profile');
      }
    } else {
      // Default to seeded admin in demo mode if already demo or previewing
      if (api.isDemoMode()) {
        const defaultUser = SEEDED_USERS['security.admin'];
        setUser(defaultUser);
        const mockTok = 'aegis-tok-security.admin-session';
        setToken(mockTok);
        api.setStoredToken(mockTok);
        localStorage.setItem('aegis_user_profile', JSON.stringify(defaultUser));
      }
    }
    setIsLoading(false);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    setIsLoading(true);
    try {
      const result = await api.login(username, password);
      if (result.mfa) {
        setMfaChallenge(result.mfa);
        setIsLoading(false);
        return { mfaRequired: true };
      }

      if (result.auth) {
        setUser(result.auth.user);
        setToken(result.auth.access_token);
        localStorage.setItem('aegis_user_profile', JSON.stringify(result.auth.user));
        setMfaChallenge(null);
        setIsDemo(api.isDemoMode());
        setIsLoading(false);
        return { mfaRequired: false };
      }
      throw new Error('Unexpected login response shape');
    } catch (err) {
      setIsLoading(false);
      throw err;
    }
  }, []);

  const verifyMfa = useCallback(async (code: string) => {
    if (!mfaChallenge) throw new Error('No pending MFA challenge');
    setIsLoading(true);
    try {
      const auth = await api.verifyMfa(mfaChallenge.mfa_challenge_id, code);
      setUser(auth.user);
      setToken(auth.access_token);
      localStorage.setItem('aegis_user_profile', JSON.stringify(auth.user));
      setMfaChallenge(null);
      setIsLoading(false);
    } catch (err) {
      setIsLoading(false);
      throw err;
    }
  }, [mfaChallenge]);

  const cancelMfa = useCallback(() => {
    setMfaChallenge(null);
  }, []);

  const logout = useCallback(() => {
    api.clearStoredToken();
    localStorage.removeItem('aegis_user_profile');
    setUser(null);
    setToken(null);
    setMfaChallenge(null);
  }, []);

  const hasPermission = useCallback((permission: string): boolean => {
    if (!user || !user.permissions) return false;
    return user.permissions.includes(permission);
  }, [user]);

  const hasAnyPermission = useCallback((permissions: string[]): boolean => {
    if (!user || !user.permissions) return false;
    if (permissions.length === 0) return true;
    return permissions.some((p) => user.permissions.includes(p));
  }, [user]);

  const hasAllPermissions = useCallback((permissions: string[]): boolean => {
    if (!user || !user.permissions) return false;
    if (permissions.length === 0) return true;
    return permissions.every((p) => user.permissions.includes(p));
  }, [user]);

  const setApiUrl = useCallback((url: string) => {
    api.setApiBaseUrl(url);
    setApiBaseUrlState(url);
  }, []);

  const toggleDemoMode = useCallback((enabled?: boolean) => {
    const next = enabled !== undefined ? enabled : !isDemo;
    api.setDemoMode(next);
    setIsDemo(next);
  }, [isDemo]);

  // Quick switch between seeded test accounts for verification & evaluation
  const switchUser = useCallback((username: string) => {
    const u = SEEDED_USERS[username];
    if (u) {
      setUser(u);
      const mockTok = `aegis-tok-${username}-switch`;
      setToken(mockTok);
      api.setStoredToken(mockTok);
      localStorage.setItem('aegis_user_profile', JSON.stringify(u));
    }
  }, []);

  const switchRole = useCallback((roleOrUsername: string) => {
    const roleMap: Record<string, string> = {
      'Security Admin': 'security.admin',
      'Asset Owner': 'asset.owner',
      'Risk Approver': 'risk.approver',
      Auditor: 'auditor',
    };
    const target = roleMap[roleOrUsername] || roleOrUsername;
    switchUser(target);
  }, [switchUser]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user && !!token,
        isLoading,
        loading: isLoading,
        mfaChallenge,
        apiBaseUrl,
        isDemo,
        login,
        verifyMfa,
        cancelMfa,
        logout,
        hasPermission,
        hasAnyPermission,
        hasAllPermissions,
        setApiUrl,
        toggleDemoMode,
        switchUser,
        switchRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
