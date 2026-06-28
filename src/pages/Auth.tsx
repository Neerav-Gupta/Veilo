import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, KeyRound, ArrowRight } from 'lucide-react';
import { useAppStore } from '../store/appStore';
export default function Auth() {
  const { isSetup, isLocked, setAuthenticated, setIsSetup, setLocked, addNotification } = useAppStore();
  const [mode, setMode] = useState<'login' | 'setup'>('login');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMode(!isSetup ? 'setup' : 'login');
  }, [isSetup]);

  const strengthLevel = () => {
    if (password.length === 0) return 0;
    if (password.length < 6)  return 1;
    if (password.length < 10) return 2;
    if (password.length < 14) return 3;
    return 4;
  };

  const strengthLabel = ['', 'Too short', 'Weak', 'Good', 'Strong'];
  const strengthColor = ['', '#EF4444', '#F59E0B', '#60A5FA', '#22C55E'];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'setup') {
        if (password.length < 6)         { setError('Password must be at least 6 characters'); return; }
        if (password !== confirmPassword) { setError('Passwords do not match'); return; }
        const res = await window.veilo.auth.setup(password);
        if (res.success) {
          setIsSetup(true); setAuthenticated(true); setLocked(false);
          addNotification({ type: 'success', title: 'Vault Created', message: 'Your secure vault is ready.' });
        } else { setError(res.error || 'Setup failed'); }
      } else {
        const res = await window.veilo.auth.login(password);
        if (res.success) {
          setAuthenticated(true); setLocked(false);
          addNotification({ type: 'success', title: 'Unlocked', message: 'Welcome back to Veilo.' });
        } else { setError(res.error || 'Incorrect password'); }
      }
    } finally { setLoading(false); }
  };

  const sl = strengthLevel();

  return (
    <div className="h-screen flex flex-col overflow-hidden" style={{ background: 'var(--bg-base)' }}>
      {/* Space for macOS traffic lights */}
      <div className="flex-shrink-0 drag-region" style={{ height: 44 }} />
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-[360px] animate-slide-up">

          {/* Logo block */}
          <div className="flex flex-col items-center mb-10">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center mb-5"
              style={{
                background: 'linear-gradient(135deg, #A78BFA, #6366F1)',
                boxShadow: '0 0 32px rgba(129,140,248,0.3)',
              }}
            >
              <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
                <path d="M3 5L13 21L23 5" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-tx-primary mb-1">Veilo</h1>
            <p className="text-sm text-center" style={{ color: 'var(--tx-muted)' }}>
              Hide encrypted data inside ordinary images.
            </p>
          </div>

          {/* Card */}
          <div className="card" style={{ padding: '28px' }}>
            <h2 className="text-base font-semibold text-tx-primary mb-1">
              {isLocked ? 'Vault Locked' : mode === 'setup' ? 'Create your vault' : 'Unlock your vault'}
            </h2>
            <p className="text-sm mb-6" style={{ color: 'var(--tx-muted)' }}>
              {isLocked
                ? 'Enter your master password to continue'
                : mode === 'setup'
                ? 'Choose a strong master password to protect your data'
                : 'Enter your master password'}
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">Master password</label>
                <div className="relative">
                  <KeyRound size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--tx-muted)' }} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setError(''); }}
                    className="input pl-10 pr-10"
                    placeholder={mode === 'setup' ? 'Create a strong password...' : 'Enter your password...'}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 transition-colors"
                    style={{ color: 'var(--tx-muted)' }}
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              {mode === 'setup' && password && (
                <div>
                  <div className="flex gap-1 mb-1">
                    {[1,2,3,4].map((lvl) => (
                      <div
                        key={lvl}
                        className="h-1 flex-1 rounded-full transition-all duration-300"
                        style={{ background: sl >= lvl ? strengthColor[sl] : 'var(--border-2)' }}
                      />
                    ))}
                  </div>
                  <p className="text-xs" style={{ color: strengthColor[sl] }}>{strengthLabel[sl]}</p>
                </div>
              )}

              {mode === 'setup' && (
                <div>
                  <label className="label">Confirm password</label>
                  <div className="relative">
                    <KeyRound size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--tx-muted)' }} />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => { setConfirmPassword(e.target.value); setError(''); }}
                      className="input pl-10"
                      placeholder="Confirm your password..."
                    />
                  </div>
                </div>
              )}

              {error && (
                <div
                  className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm"
                  style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#EF4444' }}
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !password}
                className="btn-primary w-full justify-center mt-2"
                style={{ padding: '11px 0' }}
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-th-4 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    {mode === 'setup' ? 'Initialize Vault' : 'Unlock Vault'}
                    <ArrowRight size={15} />
                  </>
                )}
              </button>
            </form>
          </div>

          <p className="text-center text-xs mt-5" style={{ color: 'var(--tx-muted)' }}>
            Protected with AES-256-GCM · PBKDF2 key derivation
          </p>
        </div>
      </div>
    </div>
  );
}
