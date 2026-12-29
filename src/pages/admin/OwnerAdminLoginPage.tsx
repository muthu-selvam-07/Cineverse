import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

const ADMIN_BASE =
  typeof __CINEVERSE_APP_MODE__ !== 'undefined' && __CINEVERSE_APP_MODE__ === 'admin'
    ? ''
    : '/owner-control';

export function OwnerAdminLoginPage() {
  const { user, isAdmin, isLoading, refreshAccount } = useAuth();
  const { success } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && user && isAdmin) {
      navigate(`${ADMIN_BASE}/dashboard`, { replace: true });
    }
  }, [isLoading, user, isAdmin, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMsg('Invalid administrator email or password.');
        return;
      }

      // Strictly verify server-side admin allowlist row before allowing entry
      const { data: verified, error: rpcErr } = await supabase.rpc('is_current_user_admin');
      if (rpcErr || !verified) {
        await supabase.auth.signOut();
        setErrorMsg('This account does not have owner administrator access.');
        return;
      }

      await refreshAccount();
      success('Welcome back to Cineverse Owner Control.');
      navigate(`${ADMIN_BASE}/dashboard`, { replace: true });
    } catch {
      setErrorMsg('Unable to verify credentials right now. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setResetMessage(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setErrorMsg('Enter your administrator email first, then click "Forgot password?".');
      return;
    }
    setResetBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo: `${window.location.origin}${ADMIN_BASE}/reset-password`,
      });
      if (error) {
        setErrorMsg('Could not send reset email. Check the address or try again shortly.');
        return;
      }
      setResetMessage('If this email matches an account, a password reset link has been sent.');
    } catch {
      setErrorMsg('Unable to send reset email right now.');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F0E8] px-5 py-12 text-[#25211E]">
      <div className="w-full max-w-md overflow-hidden rounded-md border border-[#D5C8B9] bg-[#FFFCF7] shadow-[0_24px_60px_-24px_rgba(37,33,30,0.22)]">
        <div className="border-b border-[#D5C8B9] bg-[#25211E] px-8 py-7 text-[#F5F0E8]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-[#873B45] text-[#FFFCF7]">
              <ShieldCheck className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <div>
              <p className="font-serif text-2xl font-medium leading-none tracking-wide">CINEVERSE</p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#BD8068]">
                Private Owner Control
              </p>
            </div>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-[#DED3C6]">
            Authorized platform owner access only. Permissions are verified server-side on every request.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-8">
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-md border border-[#DFBDC2] bg-[#F2E4E6] px-4 py-3 text-xs text-[#8C2F39]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {resetMessage && (
            <div className="flex items-start gap-2.5 rounded-md border border-[#C3D6CA] bg-[#E8F0EB] px-4 py-3 text-xs text-[#244B37]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5D46]" />
              <span>{resetMessage}</span>
            </div>
          )}

          <div>
            <label className="cine-label" htmlFor="owner-email">Administrator Email</label>
            <input
              id="owner-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@yourdomain.com"
              className="cine-input"
            />
          </div>

          <div>
            <label className="cine-label" htmlFor="owner-password">Password</label>
            <input
              id="owner-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="cine-input"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-sm bg-[#873B45] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7] transition-colors hover:bg-[#6E2E37] disabled:opacity-55"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>{busy ? 'Verifying...' : 'Sign In to Control Center'}</span>
          </button>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              disabled={resetBusy}
              onClick={handleForgotPassword}
              className="text-xs font-medium text-[#873B45] underline underline-offset-4 hover:text-[#6E2E37] disabled:opacity-50"
            >
              {resetBusy ? 'Sending reset link...' : 'Forgot password?'}
            </button>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#766D65]">
              No public signup
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
