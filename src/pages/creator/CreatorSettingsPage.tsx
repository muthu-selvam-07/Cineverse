import { useEffect, useState } from 'react';
import { Upload } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { updateCreatorProfile } from '../../services/creatorService';
import { supabase, uploadStorageAsset } from '../../lib/supabase';
import { PageTransition } from '../../components/MotionPrimitives';
import { getErrorMessage } from '../../lib/format';

export function CreatorSettingsPage() {
  const { user, creatorProfile, refreshAccount } = useAuth();
  const { success, error: showError } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [bio, setBio] = useState('');
  const [country, setCountry] = useState('');
  const [stateVal, setStateVal] = useState('');
  const [city, setCity] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [instagram, setInstagram] = useState('');
  const [imdb, setImdb] = useState('');
  const [saving, setSaving] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    if (!creatorProfile) return;
    setDisplayName(creatorProfile.display_name ?? '');
    setCompanyName(creatorProfile.company_name ?? '');
    setBio(creatorProfile.bio ?? '');
    setCountry(creatorProfile.country ?? '');
    setStateVal(creatorProfile.state ?? '');
    setCity(creatorProfile.city ?? '');
    setWebsiteUrl(creatorProfile.website_url ?? '');
    setInstagram(creatorProfile.social_links?.instagram ?? '');
    setImdb(creatorProfile.social_links?.imdb ?? '');
  }, [creatorProfile]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user || !creatorProfile) return;
    try {
      const up = await uploadStorageAsset('avatars', user.id, file, 'creator-avatar');
      await updateCreatorProfile(creatorProfile.id, { avatar_url: up.publicUrl });
      await refreshAccount();
      success('Profile avatar updated.');
    } catch (err) {
      showError(getErrorMessage(err));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creatorProfile) return;
    setSaving(true);
    try {
      await updateCreatorProfile(creatorProfile.id, {
        display_name: displayName.trim(),
        company_name: companyName.trim() || null,
        bio: bio.trim() || null,
        country: country.trim() || null,
        state: stateVal.trim() || null,
        city: city.trim() || null,
        website_url: websiteUrl.trim() || null,
        social_links: {
          ...(creatorProfile.social_links ?? {}),
          instagram: instagram.trim(),
          imdb: imdb.trim(),
        },
      });
      await refreshAccount();
      success('Creator studio settings saved.');
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showError('New password must be at least 6 characters.');
      return;
    }
    setPwBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);
      setNewPassword('');
      success('Password updated.');
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <PageTransition className="max-w-3xl space-y-8">
      <div className="border-b border-[#DED3C6] pb-6">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
          Studio Preferences
        </p>
        <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[48px]">Settings</h1>
      </div>

      <form onSubmit={handleSaveProfile} className="cv-card space-y-5 p-6 sm:p-8">
        <h2 className="font-serif text-2xl font-medium text-[#25211E]">Filmmaker Profile</h2>

        <div className="flex items-center gap-4 rounded-md border border-[#DED3C6] bg-[#F5F0E8] p-4">
          <div className="h-14 w-14 overflow-hidden rounded-full border border-[#DED3C6] bg-[#FFFCF7]">
            {creatorProfile?.avatar_url ? (
              <img src={creatorProfile.avatar_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center font-serif text-xl font-medium text-[#873B45]">
                {creatorProfile?.display_name.slice(0, 1).toUpperCase()}
              </div>
            )}
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-[#25211E]">Profile Portrait</p>
            <p className="text-xs text-[#766D65]">Displayed on your films and public filmmaker page.</p>
          </div>
          <label className="cursor-pointer rounded-sm border border-[#CBBCAE] bg-[#FFFCF7] px-3.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#873B45] hover:border-[#873B45]">
            <span className="inline-flex items-center gap-1.5">
              <Upload className="h-3 w-3" /> Change
            </span>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleAvatarChange} />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="cine-label">Creator Display Name</label>
            <input type="text" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="cine-input" />
          </div>
          <div>
            <label className="cine-label">Production House (optional)</label>
            <input type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="cine-input" />
          </div>
        </div>

        <div>
          <label className="cine-label">Biography</label>
          <textarea rows={4} value={bio} onChange={(e) => setBio(e.target.value)} className="cine-input resize-none" />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="cine-label">Country</label>
            <input type="text" value={country} onChange={(e) => setCountry(e.target.value)} className="cine-input" />
          </div>
          <div>
            <label className="cine-label">State</label>
            <input type="text" value={stateVal} onChange={(e) => setStateVal(e.target.value)} className="cine-input" />
          </div>
          <div>
            <label className="cine-label">City</label>
            <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className="cine-input" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="cine-label">Website</label>
            <input type="url" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://" className="cine-input" />
          </div>
          <div>
            <label className="cine-label">Instagram</label>
            <input type="text" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@handle" className="cine-input" />
          </div>
          <div>
            <label className="cine-label">IMDb URL</label>
            <input type="text" value={imdb} onChange={(e) => setImdb(e.target.value)} placeholder="https://imdb.com/name/..." className="cine-input" />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-sm bg-[#873B45] px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7] hover:bg-[#6E2E37] disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      <form onSubmit={handlePasswordChange} className="cv-card space-y-4 p-6 sm:p-8">
        <h2 className="font-serif text-2xl font-medium text-[#25211E]">Security</h2>
        <p className="text-xs text-[#5C534B]">Signed in as <strong className="text-[#25211E]">{user?.email}</strong></p>
        <div className="max-w-sm">
          <label className="cine-label">New Password</label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            className="cine-input"
          />
        </div>
        <button
          type="submit"
          disabled={pwBusy || !newPassword}
          className="rounded-sm border border-[#25211E] bg-[#FFFCF7] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#25211E] hover:bg-[#25211E] hover:text-[#FFFCF7] disabled:opacity-50"
        >
          {pwBusy ? 'Updating...' : 'Update Password'}
        </button>
      </form>
    </PageTransition>
  );
}
