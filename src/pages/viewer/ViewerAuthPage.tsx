import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clapperboard, MailCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { PageTransition } from '../../components/MotionPrimitives';
import { getErrorMessage } from '../../lib/format';

export function ViewerAuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { signIn, signUpViewer, isConfigured } = useAuth();
  const { success, error: showError } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmSent, setConfirmSent] = useState(false);

  const isRegister = mode === 'register';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      if (isRegister) {
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        const res = await signUpViewer({ fullName, email, password });
        if (res.needsEmailConfirmation) {
          setConfirmSent(true);
        } else {
          success('Welcome to Cineverse.');
          navigate('/');
        }
      } else {
        await signIn(email, password);
        success('Signed in to Cineverse.');
        navigate('/');
      }
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorMsg(msg);
      showError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageTransition className="mx-auto grid max-w-[1120px] gap-8 px-5 py-12 sm:px-8 lg:grid-cols-12 lg:py-20">
      <div className="relative hidden overflow-hidden rounded-[8px] border border-[#DED3C6] bg-[#EDE4D8] shadow-sm lg:col-span-6 lg:block">
        <img
          src="/posters/last-tram-to-colaba.jpg"
          alt="Cinema atmosphere"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-10 text-[#FFFCF7]">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.22em] text-[#FFFCF7]/80">
            Audience Membership
          </p>
          <p className="mt-2 font-serif text-4xl leading-tight">
            Every Story Deserves a Screen.
          </p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#FFFCF7]/85">
            Build your personal watchlist, rate independent cinema, and follow emerging voices worldwide.
          </p>
        </div>
      </div>

      <div className="cv-card flex flex-col justify-center p-7 sm:p-10 lg:col-span-6">
        {confirmSent ? (
          <div className="space-y-4 text-center">
            <MailCheck className="mx-auto h-10 w-10 text-[#873B45]" />
            <h1 className="font-serif text-3xl font-medium text-[#25211E]">Confirm your email</h1>
            <p className="text-sm text-[#5C534B]">
              We sent a verification link to <strong className="text-[#25211E]">{email}</strong>. Click it to activate your Cineverse viewer account, then sign in.
            </p>
            <Link
              to="/login"
              className="mt-4 inline-block rounded-sm bg-[#873B45] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7]"
            >
              Go to Login
            </Link>
          </div>
        ) : (
          <>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.22em] text-[#873B45]">
              {isRegister ? 'Viewer Registration' : 'Viewer Sign In'}
            </p>
            <h1 className="mt-2 font-serif text-4xl font-medium text-[#25211E]">
              {isRegister ? 'Join Cineverse' : 'Welcome back'}
            </h1>
            <p className="mt-2 text-sm text-[#5C534B]">
              {isRegister
                ? 'Create your free viewer account using Supabase Authentication.'
                : 'Sign in to continue watching your curated shortlist.'}
            </p>

            {!isConfigured && (
              <div className="mt-5 rounded-md border border-[#E3CFAF] bg-[#F6ECDC] px-4 py-3 text-xs text-[#6D4612]">
                Supabase credentials are missing. Configure <code className="font-mono">.env.local</code> to enable real authentication.
              </div>
            )}

            {errorMsg && (
              <div className="mt-5 rounded-md border border-[#DFBDC2] bg-[#F2E4E6] px-4 py-3 text-xs text-[#8C2F39]">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
              {isRegister && (
                <div>
                  <label className="cine-label">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ananya Krishnan"
                    className="cine-input"
                  />
                </div>
              )}

              <div>
                <label className="cine-label">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="cine-input"
                />
              </div>

              <div>
                <label className="cine-label">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="cine-input"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-sm bg-[#873B45] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7] transition-colors hover:bg-[#6E2E37] disabled:opacity-50"
              >
                {busy
                  ? isRegister
                    ? 'Creating Account...'
                    : 'Signing In...'
                  : isRegister
                  ? 'Create Viewer Account'
                  : 'Sign In'}
              </button>
            </form>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#DED3C6] pt-5 text-xs text-[#5C534B]">
              <span>
                {isRegister ? 'Already have an account?' : 'New to Cineverse?'}{' '}
                <Link
                  to={isRegister ? '/login' : '/register'}
                  className="font-medium text-[#25211E] underline underline-offset-4 hover:text-[#873B45]"
                >
                  {isRegister ? 'Sign in' : 'Create account'}
                </Link>
              </span>

              <Link
                to="/creator"
                className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#873B45] hover:underline"
              >
                <Clapperboard className="h-3.5 w-3.5" />
                <span>Filmmaker? Creator Studio</span>
              </Link>
            </div>
          </>
        )}
      </div>
    </PageTransition>
  );
}
