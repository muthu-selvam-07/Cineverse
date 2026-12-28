import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { CreatorAuthLayout } from './CreatorAuthLayout';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { getErrorMessage } from '../../lib/format';

export function CreatorLoginPage() {
  const { user, creatorProfile, isLoading, signIn, isConfigured } = useAuth();
  const { success, error: showError } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && user && creatorProfile) {
      navigate('/creator/dashboard', { replace: true });
    }
  }, [isLoading, user, creatorProfile, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const result = await signIn(email, password);
      if (result.creatorProfile) {
        success(`Welcome back, ${result.creatorProfile.display_name}.`);
        navigate('/creator/dashboard', { replace: true });
      } else {
        success('Signed in. Complete your filmmaker profile to enter Creator Studio.');
        navigate('/creator/register', { replace: true, state: { upgrade: true } });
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
    <CreatorAuthLayout>
      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-[#873B45]">
        Filmmaker Sign In
      </p>
      <h2 className="mt-2 font-serif text-4xl font-medium text-[#25211E]">
        Creator Studio
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-[#5C534B]">
        Sign in with your Cineverse creator credentials to upload short films, inspect processing status, and monitor real audience retention.
      </p>

      {!isConfigured && (
        <div className="mt-5 rounded-md border border-[#E3CFAF] bg-[#F6ECDC] px-4 py-3 text-xs text-[#6D4612]">
          Connect Supabase in <code className="font-mono">.env.local</code> to activate creator authentication.
        </div>
      )}

      {user && !creatorProfile && (
        <div className="mt-5 rounded-md border border-[#E3CFAF] bg-[#F6ECDC] p-4 text-xs text-[#6D4612]">
          <p className="font-semibold text-[#25211E]">Viewer account detected ({user.email})</p>
          <p className="mt-1 text-[#5C534B]">
            You don&apos;t need a second account. Activate your Filmmaker Studio profile right now using this login.
          </p>
          <Link
            to="/creator/register"
            className="mt-3 inline-flex items-center gap-1.5 rounded-sm bg-[#873B45] px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#FFFCF7]"
          >
            <span>Activate Filmmaker Profile</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {errorMsg && (
        <div className="mt-5 rounded-md border border-[#DFBDC2] bg-[#F2E4E6] px-4 py-3 text-xs text-[#8C2F39]">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-7 space-y-4">
        <div>
          <label className="cine-label">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="director@studio.com"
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
            placeholder="Enter your password"
            className="cine-input"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-sm bg-[#873B45] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7] transition-colors hover:bg-[#6E2E37] disabled:opacity-50"
        >
          {busy ? 'Signing In...' : 'Enter Creator Dashboard'}
        </button>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#DED3C6] pt-5 text-xs text-[#5C534B]">
        <span>
          New filmmaker?{' '}
          <Link to="/creator/register" className="font-medium text-[#25211E] underline underline-offset-4 hover:text-[#873B45]">
            Create Creator Account
          </Link>
        </span>
        <Link to="/" className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#766D65] hover:text-[#25211E]">
          Viewer Site
        </Link>
      </div>
    </CreatorAuthLayout>
  );
}
