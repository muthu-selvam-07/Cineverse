import { useEffect, useState } from 'react';
import { Save, KeyRound, AlertCircle, CheckCircle2 } from 'lucide-react';
import { fetchAdminSettings, updateAdminSettings } from '../../services/adminService';
import { supabase } from '../../lib/supabase';
import type { PlatformSettings } from '../../config/features';
import type { SubscriptionPlan } from '../../types/database';
import { useToast } from '../../contexts/ToastContext';
import { DashboardSkeleton } from '../../components/Skeletons';
import { formatBytes, formatInrFromPaise, getErrorMessage } from '../../lib/format';

export function OwnerAdminSettingsPage() {
  const { success, error: showError } = useToast();
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [maxMinutes, setMaxMinutes] = useState(20);
  const [maxStorageMb, setMaxStorageMb] = useState(200);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaved, setPwSaved] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSaved(false);
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('Passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setPwError(error.message || 'Could not update password. Try signing in again.');
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setPwSaved(true);
      success('Owner account password updated.');
    } catch {
      setPwError('Unable to update password right now.');
    } finally {
      setPwBusy(false);
    }
  };

  useEffect(() => {
    fetchAdminSettings()
      .then((res) => {
        setSettings(res.settings);
        setPlans(res.plans);
        setMaxMinutes(Math.round(res.settings.max_video_duration_seconds / 60));
        setMaxStorageMb(Math.round(res.settings.max_creator_storage_bytes / (1024 * 1024)));
      })
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [showError]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await updateAdminSettings({
        viewer_platform_enabled: settings.viewer_platform_enabled,
        creator_platform_enabled: settings.creator_platform_enabled,
        subscriptions_enabled: settings.subscriptions_enabled,
        auto_approve_films: settings.auto_approve_films,
        max_video_duration_seconds: Math.max(1, maxMinutes) * 60,
        max_creator_storage_bytes: Math.max(10, maxStorageMb) * 1024 * 1024,
        active_user_window_days: settings.active_user_window_days,
        maintenance_message: settings.maintenance_message?.trim() || null,
      });
      setSettings(res.settings);
      success('Platform settings saved and applied live.');
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !settings) return <DashboardSkeleton />;

  return (
    <div className="space-y-8">
      <div className="border-b border-[#DED3C6] pb-6">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
          Global Configuration
        </p>
        <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[46px]">
          Platform Settings
        </h1>
        <p className="mt-1 text-sm text-[#5C534B]">
          Control both the Viewer and Creator experiences, upload quotas, automatic publishing, and future billing readiness.
        </p>
      </div>

      <form onSubmit={handleSave} className="cv-card space-y-6 p-6 sm:p-8">
        <h2 className="font-serif text-2xl font-medium text-[#25211E]">Website &amp; Workflow Controls</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          {[
            {
              key: 'viewer_platform_enabled' as const,
              title: 'Viewer Website Status',
              desc: 'When off, visitors see a polite maintenance notice while browsing.',
            },
            {
              key: 'creator_platform_enabled' as const,
              title: 'Creator Website & Uploads',
              desc: 'When off, new video upload sessions are temporarily paused.',
            },
            {
              key: 'auto_approve_films' as const,
              title: 'Automatic Film Publishing',
              desc: 'Automatically approve & publish films once Mux confirms the stream is ready.',
            },
            {
              key: 'subscriptions_enabled' as const,
              title: 'Subscriptions & Payments',
              desc: 'Keep off to show "Coming Soon" and block Razorpay checkout requests.',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-start justify-between gap-4 rounded-md border border-[#DED3C6] bg-[#F5F0E8] p-4"
            >
              <div>
                <p className="text-sm font-semibold text-[#25211E]">{item.title}</p>
                <p className="mt-1 text-xs text-[#5C534B]">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={settings[item.key]}
                onChange={(e) => setSettings({ ...settings, [item.key]: e.target.checked })}
                className="mt-1 h-4 w-4 shrink-0 accent-[#873B45]"
              />
            </label>
          ))}
        </div>

        <div className="grid gap-5 border-t border-[#DED3C6] pt-6 sm:grid-cols-3">
          <div>
            <label className="cine-label">Max Video Duration (minutes)</label>
            <input
              type="number"
              min={1}
              max={180}
              value={maxMinutes}
              onChange={(e) => setMaxMinutes(Number(e.target.value))}
              className="cine-input"
            />
          </div>
          <div>
            <label className="cine-label">Creator Storage Limit (MB)</label>
            <input
              type="number"
              min={10}
              max={102400}
              value={maxStorageMb}
              onChange={(e) => setMaxStorageMb(Number(e.target.value))}
              className="cine-input"
            />
          </div>
          <div>
            <label className="cine-label">Active User Window (days)</label>
            <input
              type="number"
              min={1}
              max={90}
              value={settings.active_user_window_days}
              onChange={(e) =>
                setSettings({ ...settings, active_user_window_days: Number(e.target.value) })
              }
              className="cine-input"
            />
          </div>
        </div>

        <div>
          <label className="cine-label">Maintenance Banner Message (optional)</label>
          <input
            type="text"
            value={settings.maintenance_message ?? ''}
            onChange={(e) => setSettings({ ...settings, maintenance_message: e.target.value })}
            placeholder="We are upgrading Cineverse and will be back shortly."
            className="cine-input"
          />
        </div>

        <div className="flex justify-end border-t border-[#DED3C6] pt-5">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-sm bg-[#873B45] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7] hover:bg-[#6E2E37] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Platform Settings'}</span>
          </button>
        </div>
      </form>

      {/* Subscription Plan Reference Table */}
      <section className="cv-card overflow-x-auto p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-2xl font-medium text-[#25211E]">Subscription Plans (Reference)</h2>
          <span className={`rounded-full px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] ${
            settings.subscriptions_enabled
              ? 'bg-[#E8F0EB] text-[#2F5D46]'
              : 'bg-[#F6ECDC] text-[#8A5A19]'
          }`}>
            {settings.subscriptions_enabled ? 'Checkout Enabled' : 'Coming Soon Mode'}
          </span>
        </div>
        <table className="w-full min-w-[600px] text-left text-xs">
          <thead>
            <tr className="border-b border-[#DED3C6] font-mono text-[10px] uppercase tracking-[0.12em] text-[#766D65]">
              <th className="pb-2.5">Plan</th>
              <th className="pb-2.5">Monthly</th>
              <th className="pb-2.5">Max Duration</th>
              <th className="pb-2.5">Max Size</th>
              <th className="pb-2.5 text-right">Analytics Tier</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DED3C6]">
            {plans.map((p) => (
              <tr key={p.id}>
                <td className="py-3 font-semibold text-[#25211E]">{p.name}</td>
                <td className="py-3 font-mono">{p.monthly_price_paise === 0 ? 'Free' : formatInrFromPaise(p.monthly_price_paise)}</td>
                <td className="py-3 font-mono">{Math.round(p.max_duration_seconds / 60)} min</td>
                <td className="py-3 font-mono">{formatBytes(p.max_file_size_bytes)}</td>
                <td className="py-3 text-right font-mono uppercase">{p.analytics_tier}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Owner Account Security — Change Password */}
      <form onSubmit={handleChangePassword} className="cv-card space-y-5 p-6 sm:p-8">
        <div>
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">
            Account Security
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[#25211E]">
            Change Owner Password
          </h2>
          <p className="mt-1 text-xs text-[#5C534B]">
            Updates your password directly in Supabase Auth. Use at least 8 characters.
          </p>
        </div>

        {pwError && (
          <div className="flex items-start gap-2.5 rounded-md border border-[#DFBDC2] bg-[#F2E4E6] px-4 py-3 text-xs text-[#8C2F39]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{pwError}</span>
          </div>
        )}

        {pwSaved && (
          <div className="flex items-start gap-2.5 rounded-md border border-[#C3D6CA] bg-[#E8F0EB] px-4 py-3 text-xs text-[#244B37]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5D46]" />
            <span>Your owner password has been updated securely.</span>
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="cine-label" htmlFor="settings-new-pw">New Password</label>
            <input
              id="settings-new-pw"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="cine-input"
            />
          </div>
          <div>
            <label className="cine-label" htmlFor="settings-confirm-pw">Confirm New Password</label>
            <input
              id="settings-confirm-pw"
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
        </div>

        <div className="flex justify-end border-t border-[#DED3C6] pt-5">
          <button
            type="submit"
            disabled={pwBusy}
            className="inline-flex items-center gap-2 rounded-sm bg-[#25211E] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7] hover:bg-[#873B45] disabled:opacity-50"
          >
            <KeyRound className="h-4 w-4" />
            <span>{pwBusy ? 'Updating...' : 'Update Password'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
