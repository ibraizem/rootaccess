import { useState } from 'react';
import { Eye, EyeOff, Lock, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';

const AUTH_KEY = 'ra_admin_auth';
const DASH_KEY = 'ra_dash_auth';

interface AuthGuardProps {
  type: 'admin' | 'dashboard';
  children: React.ReactNode;
}

const ADMIN_CREDS = { user: 'superadmin', pass: 'RootAccess2026!' };
const DASH_CREDS = { user: 'demo', pass: 'demo123' };

export function AuthGuard({ type, children }: AuthGuardProps) {
  const storageKey = type === 'admin' ? AUTH_KEY : DASH_KEY;
  const [authed, setAuthed] = useState(() => {
    try { return localStorage.getItem(storageKey) === '1'; } catch { return false; }
  });
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const creds = type === 'admin' ? ADMIN_CREDS : DASH_CREDS;
  const title = type === 'admin' ? 'Super Admin Access' : 'Dashboard Login';
  const sub = type === 'admin'
    ? 'Restricted to platform administrator only.'
    : 'Sign in to access your dashboard.';

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setTimeout(() => {
      if (user === creds.user && pass === creds.pass) {
        localStorage.setItem(storageKey, '1');
        setAuthed(true);
      } else {
        setError('Invalid credentials. Access denied.');
      }
      setLoading(false);
    }, 600);
  };

  if (authed) return <>{children}</>;

  return (
    <div className="pt-14 min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="bg-[#18181b] border border-[#27272a] rounded-2xl p-8">
          <div className="text-center mb-8">
            <div className="w-12 h-12 rounded-xl bg-[#22c55e]/10 flex items-center justify-center mx-auto mb-4">
              <Lock size={20} className="text-[#22c55e]" />
            </div>
            <h1 className="text-xl font-bold text-[#fafafa] mb-2 font-display">{title}</h1>
            <p className="text-sm text-[#a1a1aa]">{sub}</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-[13px] font-medium text-[#fafafa] mb-1.5">Username</label>
              <input
                type="text"
                value={user}
                onChange={e => setUser(e.target.value)}
                placeholder="admin"
                className="w-full px-3.5 py-2.5 bg-[#09090b] border border-[#27272a] rounded-lg text-[14px] text-[#fafafa] placeholder:text-[#71717a] focus:outline-none focus:border-[#22c55e]/50 focus:ring-1 focus:ring-[#22c55e]/20 transition-colors"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#fafafa] mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={pass}
                  onChange={e => setPass(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 pr-10 bg-[#09090b] border border-[#27272a] rounded-lg text-[14px] text-[#fafafa] placeholder:text-[#71717a] focus:outline-none focus:border-[#22c55e]/50 focus:ring-1 focus:ring-[#22c55e]/20 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717a] hover:text-[#fafafa] transition-colors"
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 px-3 py-2 bg-[#ef4444]/10 border border-[#ef4444]/30 rounded-lg text-xs text-[#ef4444] font-mono">
                <AlertTriangle size={14} />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !user || !pass}
              className="w-full py-2.5 bg-[#22c55e] text-[#000] font-semibold text-[14px] rounded-lg hover:bg-[#16a34a] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-[#000]/30 border-t-[#000] rounded-full animate-spin" />
              ) : (
                'Authenticate'
              )}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-[#27272a] text-center">
            <Link to="/" className="text-xs text-[#71717a] hover:text-[#fafafa] font-mono transition-colors no-underline">
              ← back to site
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
