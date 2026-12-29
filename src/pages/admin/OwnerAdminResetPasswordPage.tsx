import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, KeyRound, AlertCircle, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../contexts/ToastContext';

const ADMIN_BASE =
  typeof __CINEVERSE_APP_MODE__ !== 'undefined' && __CINEVERSE_APP_MODE__ === 'admin'
    ? ''
    : '/owner-control';

export function OwnerAdminResetPasswordPage() {
  const { success } = useToast();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' || session) {
        setReady(true);
      }
    });

    supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) setReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password.length < 8) {
      setErrorMsg('Use at least 8 characters for your new password.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMsg(error.message || 'Unable to update password. Request a new reset link.');
        return;
      }
      setDone(true);
      setPassword('');
      setConfirmPassword('');
      success('Owner password updated successfully.');
      window.setTimeout(() => navigate(`${ADMIN_BASE}/login`, { replace: true }), 1400);
    } catch {
      setErrorMsg('Unable to update password right now. Please try again.');
    } finally {
      setBusy(false);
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
                Set New Owner Password
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-5 p-8">
          {done ? (
            <div className="space-y-4 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#2F5D46]" />
              <p className="font-serif text-2xl text-[#25211E]">Password Updated</p>
              <p className="text-sm text-[#5C534B]">Redirecting you to Owner Control sign-in...</p>
            </div>
          ) : !ready ? (
            <div className="space-y-4 text-center">
              <p className="text-sm leading-relaxed text-[#5C534B]">
                Open this page using the password reset link sent to your owner email address, or request a new link from the login page.
              </p>
              <Link
                to={`${ADMIN_BASE}/login`}
                className="inline-flex rounded-sm bg-[#873B45] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7] hover:bg-[#6E2E37]"
              >
                Back to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="flex items-start gap-2.5 rounded-md border border-[#DFBDC2] bg-[#F2E4E6] px-4 py-3 text-xs text-[#8C2F39]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="cine-label" htmlFor="new-owner-pw">New Password</label>
                <input
                  id="new-owner-pw"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="cine-input"
                />
              </div>

              <div>
                <label className="cine-label" htmlFor="confirm-owner-pw">Confirm New Password</label>
                <input
                  id="confirm-owner-pw"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="cine-input"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-sm bg-[#873B45] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7] transition-colors hover:bg-[#6E2E37] disabled:opacity-55"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{busy ? 'Updating...' : 'Save New Password'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
