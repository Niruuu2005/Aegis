/**
 * AEGIS Login Page
 * Supports credentials, MFA challenges, SSO, and seeded test accounts
 * Rethemed with Swiss editorial / Linear tokens.
 */

import React, { useState } from 'react';
import { Shield, Lock, User as UserIcon, KeyRound, ArrowRight, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import * as api from '../../services/api';

export const LoginPage: React.FC = () => {
  const { login, verifyMfa, mfaChallenge, cancelMfa, isDemo, toggleDemoMode } = useAuth();
  const { showError, showSuccess } = useToast();

  const [username, setUsername] = useState('security.admin');
  const [password, setPassword] = useState('ChangeMe123!');
  const [mfaCode, setMfaCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoading(true);

    try {
      if (mfaChallenge) {
        await verifyMfa(mfaCode);
        showSuccess('Authentication Verified', 'MFA challenge accepted.');
      } else {
        const result = await login(username, password);
        if (result.mfaRequired) {
          showSuccess('MFA Required', 'Please enter your 6-digit TOTP security code.');
        } else {
          showSuccess('Welcome to AEGIS', `Signed in as ${username}`);
        }
      }
    } catch (err: any) {
      const msg = err.message || 'Login failed. Please verify credentials.';
      setLoginError(msg);
      showError('Authentication Failed', err);
    } finally {
      setLoading(false);
    }
  };

  const selectPreFillAccount = (user: string) => {
    setUsername(user);
    setPassword('ChangeMe123!');
    setLoginError(null);
  };

  const handleSsoClick = () => {
    try {
      api.startOidcLogin();
    } catch (e: any) {
      showError('SSO Redirect', e.message);
    }
  };

  return (
    <div
      id="aegis-login-page"
      className="min-h-screen bg-bg text-fg flex flex-col justify-center items-center p-4 relative overflow-hidden"
    >
      <div className="w-full max-w-md relative z-10">
        {/* Brand Logo & Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-[4px] bg-raised border border-line-strong mb-4">
            <Shield className="w-6 h-6 text-accent" />
          </div>
          <h1 className="text-xl font-medium tracking-tight text-fg font-mono flex items-center justify-center gap-2">
            AEGIS <span className="text-xs font-sans px-1.5 py-0.5 rounded-[2px] bg-raised text-muted border border-line font-medium">SCM</span>
          </h1>
          <p className="text-xs text-muted mt-1 font-mono">
            Security Configuration Management Platform
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-surface border border-line rounded-[4px] p-6 shadow-xs">
          {mfaChallenge ? (
            /* MFA Challenge View */
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="text-center pb-2">
                <div className="w-9 h-9 rounded-[4px] bg-raised border border-line-strong flex items-center justify-center mx-auto text-accent mb-2">
                  <KeyRound className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-medium text-fg">Multi-Factor Authentication</h2>
                <p className="text-xs text-muted mt-1 font-mono">
                  {mfaChallenge.message || 'Enter your 6-digit TOTP authenticator code.'}
                </p>
              </div>

              {loginError && (
                <div className="p-3 bg-critical-bg border border-critical rounded-[4px] text-xs text-critical flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-critical shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-fg mb-1.5 font-mono">
                  6-Digit Verification Code
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  autoFocus
                  required
                  className="w-full text-center tracking-[0.4em] font-mono text-lg py-2 px-4 rounded-[4px] bg-raised border border-line-strong text-fg placeholder-muted focus:outline-none focus:border-accent"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={cancelMfa}
                  className="flex-1 py-1.5 text-xs font-medium rounded-[4px] border border-line-strong text-muted hover:text-fg hover:bg-raised"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || mfaCode.length !== 6}
                  className="flex-1 py-1.5 text-xs font-medium rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent disabled:opacity-50 transition"
                >
                  {loading ? 'Verifying...' : 'Verify Code'}
                </button>
              </div>
            </form>
          ) : (
            /* Primary Credentials View */
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-center justify-between pb-1">
                <h2 className="text-sm font-medium text-fg">Sign In to Dashboard</h2>
                {isDemo && (
                  <span className="text-[10px] px-2 py-0.5 rounded-[2px] font-mono bg-warning-bg text-warning border border-warning">
                    Seeded Demo Mode
                  </span>
                )}
              </div>

              {loginError && (
                <div className="p-3 bg-critical-bg border border-critical rounded-[4px] text-xs text-critical flex flex-col gap-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-critical shrink-0 mt-0.5" />
                    <span>{loginError}</span>
                  </div>
                  {!isDemo && (
                    <button
                      type="button"
                      onClick={() => {
                        toggleDemoMode(true);
                        setLoginError(null);
                        showSuccess('Demo Mode Activated', 'Now utilizing seeded security database.');
                      }}
                      className="self-start text-[11px] font-medium text-accent hover:underline flex items-center gap-1"
                    >
                      Click here to switch to Seeded Demo Dataset →
                    </button>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-fg mb-1.5 font-mono">
                  Username or System Identity
                </label>
                <div className="relative">
                  <UserIcon className="w-3.5 h-3.5 text-muted absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    placeholder="security.admin"
                    className="w-full pl-9 pr-3 py-1.5 rounded-[4px] bg-raised border border-line-strong text-fg text-xs font-mono placeholder-muted focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-fg mb-1.5 font-mono">Password</label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-muted absolute left-3 top-2.5" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="••••••••••••"
                    className="w-full pl-9 pr-3 py-1.5 rounded-[4px] bg-raised border border-line-strong text-fg text-xs font-mono placeholder-muted focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2 px-4 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs transition flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {loading ? 'Authenticating...' : 'Sign In with Credentials'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <div className="relative my-3">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-line" />
                </div>
                <div className="relative flex justify-center text-[10px] uppercase font-mono">
                  <span className="bg-surface px-2 text-muted">Or Lab SSO</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSsoClick}
                className="w-full py-1.5 px-3 rounded-[4px] border border-line-strong hover:bg-raised text-fg text-xs font-medium transition flex items-center justify-center gap-2 font-mono"
              >
                Continue with Enterprise SSO (OIDC)
              </button>
            </form>
          )}

          {/* Seeded Accounts Quick-Fill Panel */}
          <div className="mt-5 pt-4 border-t border-line">
            <p className="text-[11px] font-medium text-muted uppercase tracking-wider mb-2 font-mono">
              Seeded Test Personas (password: <code className="text-fg font-mono">ChangeMe123!</code>):
            </p>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => selectPreFillAccount('security.admin')}
                className={`text-left p-2 rounded-[4px] border transition ${
                  username === 'security.admin'
                    ? 'bg-raised border-accent text-fg'
                    : 'bg-surface border-line text-muted hover:border-line-strong'
                }`}
              >
                <div className="font-medium text-[11px] text-fg font-mono">security.admin</div>
                <div className="text-[10px] text-muted">Security Admin (Full)</div>
              </button>

              <button
                type="button"
                onClick={() => selectPreFillAccount('asset.owner')}
                className={`text-left p-2 rounded-[4px] border transition ${
                  username === 'asset.owner'
                    ? 'bg-raised border-accent text-fg'
                    : 'bg-surface border-line text-muted hover:border-line-strong'
                }`}
              >
                <div className="font-medium text-[11px] text-fg font-mono">asset.owner</div>
                <div className="text-[10px] text-muted">Asset Owner (Remediate)</div>
              </button>

              <button
                type="button"
                onClick={() => selectPreFillAccount('risk.approver')}
                className={`text-left p-2 rounded-[4px] border transition ${
                  username === 'risk.approver'
                    ? 'bg-raised border-accent text-fg'
                    : 'bg-surface border-line text-muted hover:border-line-strong'
                }`}
              >
                <div className="font-medium text-[11px] text-fg font-mono">risk.approver</div>
                <div className="text-[10px] text-muted">Risk Approver (MFA)</div>
              </button>

              <button
                type="button"
                onClick={() => selectPreFillAccount('auditor')}
                className={`text-left p-2 rounded-[4px] border transition ${
                  username === 'auditor'
                    ? 'bg-raised border-accent text-fg'
                    : 'bg-surface border-line text-muted hover:border-line-strong'
                }`}
              >
                <div className="font-medium text-[11px] text-fg font-mono">auditor</div>
                <div className="text-[10px] text-muted">Auditor (Read-Only)</div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
