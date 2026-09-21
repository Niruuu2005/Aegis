import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('user');
    return stored ? JSON.parse(stored) : null;
  });

  useEffect(() => {
    const handleAuthExpired = () => {
      setUser(null);
      if (window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    };
    window.addEventListener('auth-expired', handleAuthExpired);
    return () => window.removeEventListener('auth-expired', handleAuthExpired);
  }, []);

  const login = async (username, password, mfaCode) => {
    try {
      const payload = { username, password };
      if (mfaCode) payload.mfa_code = mfaCode;
      const response = await api.post('/auth/login', payload);
      if (response.mfa_required) {
        return {
          success: false,
          mfa_required: true,
          mfa_challenge_id: response.mfa_challenge_id,
          error: response.message || 'MFA required'
        };
      }
      localStorage.setItem('access_token', response.access_token);
      localStorage.setItem('user', JSON.stringify(response.user));
      setUser(response.user);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const completeMfa = async (mfaChallengeId, mfaCode) => {
    try {
      const response = await api.post('/auth/mfa/verify', {
        mfa_challenge_id: mfaChallengeId,
        mfa_code: mfaCode
      });
      localStorage.setItem('access_token', response.access_token);
      localStorage.setItem('user', JSON.stringify(response.user));
      setUser(response.user);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const startSso = async () => {
    const started = await api.get('/auth/oidc/start');
    const code = started.code
      || new URL(started.authorizationUrl, window.location.origin).searchParams.get('code');
    const state = started.state
      || new URL(started.authorizationUrl, window.location.origin).searchParams.get('state')
      || '';
    const response = await api.get(`/auth/oidc/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`);
    if (response.mfa_required) {
      return {
        success: false,
        mfa_required: true,
        mfa_challenge_id: response.mfa_challenge_id,
        error: response.message
      };
    }
    localStorage.setItem('access_token', response.access_token);
    localStorage.setItem('user', JSON.stringify(response.user));
    setUser(response.user);
    return { success: true };
  };

  const logout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
    setUser(null);
  };

  const hasPermission = (permission) => {
    if (!user || !user.permissions) return false;
    return user.permissions.includes(permission);
  };

  return (
    <AuthContext.Provider value={{
      user, login, completeMfa, startSso, logout, hasPermission, isAuthenticated: !!user
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
