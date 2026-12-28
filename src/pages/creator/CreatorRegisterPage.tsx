import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MailCheck, Upload } from 'lucide-react';
import { CreatorAuthLayout } from './CreatorAuthLayout';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { getErrorMessage } from '../../lib/format';

export function CreatorRegisterPage() {
  const { user, profile, creatorProfile, isLoading, registerCreator, completeCreatorOnboarding } = useAuth();
  const { success, error: showError } = useToast();
  const navigate = useNavigate();

  const isUpgradeFlow = Boolean(user && !creatorProfile);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [country, setCountry] = useState('India');
  const [stateVal, setStateVal] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmSent, setConfirmSent] = useState(false);

  useEffect(() => {
    if (!isLoading && user && creatorProfile) {
      navigate('/creator/dashboard', { replace: true });
    }
  }, [isLoading, user, creatorProfile, navigate]);

  useEffect(() => {
    if (isUpgradeFlow && profile) {
      setFullName((v) => v || profile.full_name || '');
      setCountry((v) => v || profile.country || 'India');
      setStateVal((v) => v || profile.state || '');
      setCity((v) => v || profile.city || '');
    }
  }, [isUpgradeFlow, profile]);

  const handleAvatarPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      showError('Profile image must be under 3 MB.');
      return;
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (displayName.trim().length < 2) {
      setErrorMsg('Creator display name must be at least 2 characters.');
      return;
    }
    setBusy(true);
    try {
      if (isUpgradeFlow) {
        await completeCreatorOnboarding({
          fullName,
          displayName,
          country,
          state: stateVal,
          city,
          bio,
          avatarFile,
        });
        success('Creator profile activated. Welcome to Cineverse Studio.');
        navigate('/creator/dashboard', { replace: true });
        return;
      }

      if (password.length < 6) {
        throw new Error('Password must be at least 6 characters.');
      }

      const res = await registerCreator({
        fullName,
        email,
        password,
        displayName,
        country,
        state: stateVal,
        city,
        bio,
        avatarFile,
      });

      if (res.needsEmailConfirmation) {
        setConfirmSent(true);
      } else {
        success('Creator account created. Welcome to Cineverse Studio.');
        navigate('/creator/dashboard', { replace: true });
      }
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorMsg(msg);
      showError(msg);
    } finally {
      setBusy(false);
    }
  };

  if (confirmSent) {
    return (
      <CreatorAuthLayout>
        <div className="space-y-5 py-4 text-center">
          <MailCheck className="mx-auto h-10 w-10 text-[#873B45]" />
          <h2 className="font-serif text-3xl font-medium text-[#25211E]">Verify your filmmaker email</h2>
          <p className="text-sm leading-relaxed text-[#5C534B]">
            We sent a confirmation link to <strong className="text-[#25211E]">{email}</strong>. Once confirmed, sign in via the Creator Login portal to automatically finalize your filmmaker profile and free studio quota.
          </p>
          <Link
            to="/creator/login"
            className="inline-block rounded-sm bg-[#873B45] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7]"
          >
            Go to Creator Login
          </Link>
        </div>
      </CreatorAuthLayout>
    );
  }

  return (
    <CreatorAuthLayout
      headline="Your Story. Your Screen."
      subcopy="Create your filmmaker profile, upload short films with custom credits and subtitles, and share your work with a global audience."
    >
      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-[#873B45]">
        {isUpgradeFlow ? 'Activate Filmmaker Profile' : 'Creator Registration'}
      </p>
      <h2 className="mt-2 font-serif text-4xl font-medium text-[#25211E]">
        {isUpgradeFlow ? 'Join Cineverse Studio' : 'Register as a Creator'}
      </h2>
      <p className="mt-2 text-sm text-[#5C534B]">
        {isUpgradeFlow
          ? `Upgrading existing Cineverse account (${user?.email}) — you can continue browsing the Viewer site anytime.`
          : 'Your account connects to the shared Supabase authentication system with full filmmaker dashboard privileges.'}
      </p>

      {errorMsg && (
        <div className="mt-5 rounded-md border border-[#DFBDC2] bg-[#F2E4E6] px-4 py-3 text-xs text-[#8C2F39]">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className="flex items-center gap-4 rounded-md border border-[#DED3C6] bg-[#F5F0E8] p-3.5">
          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border border-[#DED3C6] bg-[#FFFCF7]">
            {avatarPreview ? (
              <img src={avatarPreview} alt="Avatar preview" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center font-serif text-xl font-medium text-[#873B45]">
                {(displayName || fullName || 'C').slice(0, 1).toUpperCase()}
              </div>
            )}
          </div>
          <div className="flex-1">
            <p className="text-xs font-semibold text-[#25211E]">Profile Image</p>
            <p className="text-[11px] text-[#766D65]">JPG, PNG, or WebP · Max 3 MB</p>
          </div>
          <label className="cursor-pointer rounded-sm border border-[#CBBCAE] bg-[#FFFCF7] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#873B45] hover:border-[#873B45]">
            <span className="inline-flex items-center gap-1.5">
              <Upload className="h-3 w-3" />
              Upload
            </span>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleAvatarPick} />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="cine-label">Full Name *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Karthik Subramanian"
              className="cine-input"
            />
          </div>
          <div>
            <label className="cine-label">Creator Display Name *</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Monsoon Frame Collective"
              className="cine-input"
            />
          </div>
        </div>

        {!isUpgradeFlow && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="cine-label">Email Address *</label>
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
              <label className="cine-label">Password *</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="cine-input"
              />
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="cine-label">Country *</label>
            <input
              type="text"
              required
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="India"
              className="cine-input"
            />
          </div>
          <div>
            <label className="cine-label">State</label>
            <input
              type="text"
              value={stateVal}
              onChange={(e) => setStateVal(e.target.value)}
              placeholder="Tamil Nadu"
              className="cine-input"
            />
          </div>
          <div>
            <label className="cine-label">City</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Chennai"
              className="cine-input"
            />
          </div>
        </div>

        <div>
          <label className="cine-label">Short Biography</label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            placeholder="Tell audiences about your filmmaking voice, past festivals, or visual influences..."
            className="cine-input resize-none"
            maxLength={600}
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-sm bg-[#873B45] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7] transition-colors hover:bg-[#6E2E37] disabled:opacity-50"
        >
          {busy
            ? 'Setting Up Studio...'
            : isUpgradeFlow
            ? 'Activate Creator Studio'
            : 'Create Creator Account'}
        </button>
      </form>

      {!isUpgradeFlow && (
        <p className="mt-6 border-t border-[#DED3C6] pt-5 text-xs text-[#5C534B]">
          Already registered as a creator?{' '}
          <Link to="/creator/login" className="font-medium text-[#25211E] underline underline-offset-4 hover:text-[#873B45]">
            Sign in to Creator Studio
          </Link>
        </p>
      )}
    </CreatorAuthLayout>
  );
}
