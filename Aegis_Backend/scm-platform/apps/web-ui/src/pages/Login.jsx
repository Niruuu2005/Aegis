import { useState } from 'react';
import { Shield, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

export function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaChallengeId, setMfaChallengeId] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const { login, completeMfa, startSso } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (mfaChallengeId) {
        const result = await completeMfa(mfaChallengeId, mfaCode);
        if (result.success) {
          navigate('/');
        } else {
          setError(result.error || 'MFA failed');
        }
        return;
      }

      const result = await login(username, password, mfaCode || undefined);
      if (result.success) {
        navigate('/');
      } else if (result.mfa_required) {
        setMfaChallengeId(result.mfa_challenge_id);
        setError(null);
      } else {
        setError(result.error || 'Login failed');
      }
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSso = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await startSso();
      if (result.success) {
        navigate('/');
      } else if (result.mfa_required) {
        setMfaChallengeId(result.mfa_challenge_id);
      } else {
        setError(result.error || 'SSO failed');
      }
    } catch (err) {
      setError(err.message || 'SSO unavailable (enable FEATURE_SSO)');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-emerald-500/20 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-cyan-500/20 rounded-full blur-[120px] pointer-events-none" />

      <div className="w-full max-w-md bg-slate-900/60 backdrop-blur-xl border border-slate-700/50 rounded-3xl shadow-2xl p-8 relative z-10">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center border border-slate-700 shadow-inner mb-4">
            <Shield className="w-8 h-8 text-emerald-400" />
          </div>
          <h1 className="text-2xl font-bold text-slate-100">Welcome to SCM</h1>
          <p className="text-slate-400 mt-2 text-center">Sign in to manage your security posture</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-rose-500/10 border border-rose-500/20 rounded-xl flex items-start">
            <div className="text-rose-400 text-sm">{error}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {!mfaChallengeId ? (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-slate-950/50 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50 transition-all placeholder-slate-600"
                  placeholder="Enter username"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-950/50 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50 transition-all placeholder-slate-600"
                  placeholder="••••••••"
                  required
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5 flex items-center gap-2">
                <Lock className="h-4 w-4" /> MFA code (TOTP)
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                className="w-full bg-slate-950/50 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                placeholder="6-digit code"
                required
              />
              <p className="mt-2 text-xs text-slate-500">Lab seed secret for security.admin: JBSWY3DPEHPK3PXP</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-medium py-3 rounded-xl transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : (mfaChallengeId ? 'Verify MFA' : 'Sign in')}
          </button>
        </form>

        {!mfaChallengeId && (
          <button
            type="button"
            onClick={handleSso}
            disabled={loading}
            className="mt-4 w-full border border-slate-600 text-slate-200 font-medium py-3 rounded-xl hover:bg-slate-800/80 transition disabled:opacity-50"
          >
            Continue with SSO
          </button>
        )}
      </div>
    </div>
  );
}

export default Login;
