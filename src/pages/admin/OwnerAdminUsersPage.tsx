import { useCallback, useEffect, useState } from 'react';
import { Search, ShieldOff, ShieldCheck, X } from 'lucide-react';
import {
  fetchAdminUsers,
  toggleAdminUserSuspend,
  type AdminUserItem,
} from '../../services/adminService';
import { useToast } from '../../contexts/ToastContext';
import { EmptyState } from '../../components/EmptyState';
import { DashboardSkeleton } from '../../components/Skeletons';
import { formatBytes, formatRelativeDate, getErrorMessage } from '../../lib/format';

const FILTERS = [
  { key: 'all', label: 'All Users' },
  { key: 'viewers', label: 'Viewers' },
  { key: 'creators', label: 'Creators' },
  { key: 'active', label: 'Active' },
  { key: 'inactive', label: 'Inactive' },
  { key: 'suspended', label: 'Suspended' },
] as const;

export function OwnerAdminUsersPage() {
  const { success, error: showError } = useToast();
  const [filter, setFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [activeWindowDays, setActiveWindowDays] = useState(7);
  const [loading, setLoading] = useState(true);

  const [target, setTarget] = useState<AdminUserItem | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    fetchAdminUsers({ filter, search })
      .then((res) => {
        setUsers(res.users);
        setActiveWindowDays(res.active_window_days);
      })
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [filter, search, showError]);

  useEffect(() => {
    const t = window.setTimeout(load, 200);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleConfirmSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    try {
      const nextSuspend = !target.is_suspended;
      await toggleAdminUserSuspend(target.id, nextSuspend, reason.trim() || undefined);
      success(nextSuspend ? 'Account suspended.' : 'Account reactivated.');
      setTarget(null);
      setReason('');
      load();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DED3C6] pb-6">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
            Account Directory
          </p>
          <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[46px]">
            User Management
          </h1>
          <p className="mt-1 text-sm text-[#5C534B]">
            Active users have authenticated activity within the last {activeWindowDays} days. Private passwords are never exposed.
          </p>
        </div>

        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#766D65]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, city..."
            className="cine-input pl-9"
          />
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`rounded-full px-4 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] transition-colors ${
              filter === f.key
                ? 'bg-[#25211E] text-[#FFFCF7]'
                : 'border border-[#DED3C6] bg-[#FFFCF7] text-[#5C534B] hover:border-[#873B45] hover:text-[#873B45]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <DashboardSkeleton />
      ) : users.length === 0 ? (
        <EmptyState
          title="No matching accounts"
          description="Try clearing your search term or selecting a different account filter."
        />
      ) : (
        <div className="cv-card overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#DED3C6] bg-[#EDE4D8]/60 font-mono text-[10px] uppercase tracking-[0.14em] text-[#5C534B]">
                <th className="px-5 py-3.5">Account</th>
                <th className="px-4 py-3.5">Type</th>
                <th className="px-4 py-3.5">Films / Storage</th>
                <th className="px-4 py-3.5">Registered</th>
                <th className="px-4 py-3.5">Last Active</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DED3C6]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#F5F0E8]/60">
                  <td className="px-5 py-4">
                    <p className="font-semibold text-[#25211E]">{u.full_name || u.creator_display_name || 'Unnamed User'}</p>
                    <p className="font-mono text-[11px] text-[#766D65]">{u.email || '—'}</p>
                    {u.creator_display_name && (
                      <p className="text-xs text-[#873B45]">Studio: {u.creator_display_name}</p>
                    )}
                  </td>
                  <td className="px-4 py-4">
                    <span className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] ${
                      u.is_creator ? 'bg-[#F2E4E6] text-[#873B45]' : 'bg-[#EDE4D8] text-[#5C534B]'
                    }`}>
                      {u.is_creator ? 'Creator' : 'Viewer'}
                    </span>
                  </td>
                  <td className="px-4 py-4 font-mono text-xs text-[#5C534B]">
                    {u.is_creator ? (
                      <>
                        <p className="text-[#25211E]">{u.published_films_count} live / {u.total_films_count} total</p>
                        <p className="text-[11px] text-[#766D65]">{formatBytes(u.storage_used_bytes)} used</p>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-4 font-mono text-xs text-[#5C534B]">
                    {new Date(u.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-4 font-mono text-xs text-[#5C534B]">
                    {u.last_active_at ? formatRelativeDate(u.last_active_at) : 'No record'}
                  </td>
                  <td className="px-4 py-4">
                    {u.is_suspended ? (
                      <span className="rounded-full border border-[#DFBDC2] bg-[#F2E4E6] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase text-[#8C2F39]">
                        Suspended
                      </span>
                    ) : u.is_active ? (
                      <span className="rounded-full border border-[#C3D6CA] bg-[#E8F0EB] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase text-[#2F5D46]">
                        Active
                      </span>
                    ) : (
                      <span className="rounded-full border border-[#DED3C6] bg-[#EDE4D8] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase text-[#5C534B]">
                        Inactive
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setTarget(u);
                        setReason(u.suspended_reason ?? '');
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] ${
                        u.is_suspended
                          ? 'border-[#C3D6CA] bg-[#E8F0EB] text-[#2F5D46] hover:bg-[#2F5D46] hover:text-[#FFFCF7]'
                          : 'border-[#DFBDC2] bg-[#F2E4E6] text-[#8C2F39] hover:bg-[#8C2F39] hover:text-[#FFFCF7]'
                      }`}
                    >
                      {u.is_suspended ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldOff className="h-3.5 w-3.5" />}
                      <span>{u.is_suspended ? 'Reactivate' : 'Suspend'}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Suspend / Reactivate Modal */}
      {target && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#25211E]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setTarget(null)}
        >
          <form
            onSubmit={handleConfirmSuspend}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-md border border-[#DED3C6] bg-[#FFFCF7] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#DED3C6] pb-3">
              <h3 className="font-serif text-2xl font-medium text-[#25211E]">
                {target.is_suspended ? 'Reactivate Account' : 'Suspend Account'}
              </h3>
              <button type="button" onClick={() => setTarget(null)} className="rounded-full p-1 text-[#766D65] hover:bg-[#EDE4D8]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-3 text-sm text-[#5C534B]">
              {target.is_suspended
                ? `Restore full access for ${target.email || target.full_name}.`
                : `Suspend ${target.email || target.full_name}. They will be blocked from uploading or publishing new films.`}
            </p>
            <div className="mt-4">
              <label className="cine-label">Moderation Reason (logged in audit history)</label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for suspension or reactivation..."
                className="cine-input resize-none"
              />
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setTarget(null)} className="rounded-sm border border-[#CBBCAE] px-4 py-2 text-xs font-medium uppercase text-[#5C534B]">
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`rounded-sm px-5 py-2 text-xs font-semibold uppercase text-[#FFFCF7] disabled:opacity-50 ${
                  target.is_suspended ? 'bg-[#2F5D46] hover:bg-[#244B37]' : 'bg-[#8C2F39] hover:bg-[#6E232B]'
                }`}
              >
                {busy ? 'Saving...' : target.is_suspended ? 'Reactivate' : 'Suspend Account'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
