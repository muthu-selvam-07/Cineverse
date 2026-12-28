import { useCallback, useEffect, useState } from 'react';
import { Play, Trash2, RotateCcw, Flag, Eye, Heart, MessageSquare, X } from 'lucide-react';
import {
  adminRemoveFilm,
  adminRestoreFilm,
  fetchAdminFilms,
  type AdminFilmItem,
} from '../../services/adminService';
import { useToast } from '../../contexts/ToastContext';
import { AdminVideoPlayerModal } from '../../components/AdminVideoPlayerModal';
import { EmptyState } from '../../components/EmptyState';
import { DashboardSkeleton } from '../../components/Skeletons';
import { formatBytes, formatCompactNumber, formatDuration, formatRelativeDate, getErrorMessage } from '../../lib/format';

const FILTERS = [
  { key: 'all', label: 'All Films' },
  { key: 'published', label: 'Published' },
  { key: 'processing', label: 'Processing' },
  { key: 'reported', label: 'Reported' },
  { key: 'failed', label: 'Failed' },
  { key: 'removed', label: 'Removed' },
] as const;

export function OwnerAdminFilmsPage() {
  const { success, error: showError } = useToast();
  const [filter, setFilter] = useState<string>('all');
  const [films, setFilms] = useState<AdminFilmItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [playerFilm, setPlayerFilm] = useState<AdminFilmItem | null>(null);
  const [removeTarget, setRemoveTarget] = useState<AdminFilmItem | null>(null);
  const [removeReason, setRemoveReason] = useState('');
  const [deleteMuxAsset, setDeleteMuxAsset] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    fetchAdminFilms(filter)
      .then((res) => setFilms(res.films))
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [filter, showError]);

  useEffect(() => {
    load();
  }, [load]);

  const handleConfirmRemove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!removeTarget) return;
    setBusy(true);
    try {
      const res = await adminRemoveFilm(
        removeTarget.id,
        removeReason.trim() || 'Removed by platform moderation',
        deleteMuxAsset
      );
      success(
        res.muxDeleted
          ? 'Film removed from public site and Mux video asset deleted.'
          : 'Film removed from public site. Audit record preserved.'
      );
      setRemoveTarget(null);
      setRemoveReason('');
      setDeleteMuxAsset(false);
      load();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (film: AdminFilmItem) => {
    try {
      await adminRestoreFilm(film.id);
      success(`"${film.title}" restored to published catalog.`);
      load();
    } catch (err) {
      showError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#DED3C6] pb-6">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
          Catalog Moderation
        </p>
        <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[46px]">
          Film Management
        </h1>
        <p className="mt-1 text-sm text-[#5C534B]">
          Verify streams, review reported films, unpublish violating content with an audit record, or restore intact releases.
        </p>
      </div>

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
      ) : films.length === 0 ? (
        <EmptyState
          title="No films in this view"
          description="Switch filter tabs to inspect other catalog states."
        />
      ) : (
        <div className="space-y-4">
          {films.map((film) => (
            <article key={film.id} className="cv-card flex flex-col gap-5 p-4 sm:flex-row sm:items-center sm:p-5">
              <div className="h-28 w-20 shrink-0 overflow-hidden rounded-sm border border-[#DED3C6] bg-[#EDE4D8]">
                {film.poster_url ? (
                  <img src={film.poster_url} alt={film.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center px-1 text-center text-[10px] text-[#766D65]">
                    No Poster
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.12em] ${
                    film.status === 'approved'
                      ? 'border-[#C3D6CA] bg-[#E8F0EB] text-[#2F5D46]'
                      : film.status === 'removed' || film.status === 'rejected'
                      ? 'border-[#DFBDC2] bg-[#F2E4E6] text-[#8C2F39]'
                      : 'border-[#E3CFAF] bg-[#F6ECDC] text-[#8A5A19]'
                  }`}>
                    {film.status}
                  </span>
                  <span className="rounded-full border border-[#DED3C6] bg-[#F5F0E8] px-2.5 py-0.5 font-mono text-[9px] uppercase text-[#5C534B]">
                    Video: {film.processing_status}
                  </span>
                  {film.reports_count > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#DFBDC2] bg-[#F2E4E6] px-2.5 py-0.5 font-mono text-[9px] font-medium uppercase text-[#8C2F39]">
                      <Flag className="h-3 w-3" /> {film.reports_count} report{film.reports_count === 1 ? '' : 's'}
                    </span>
                  )}
                  {film.auto_approved && (
                    <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[#766D65]">Auto-published</span>
                  )}
                </div>

                <h2 className="mt-1.5 truncate font-serif text-2xl font-medium text-[#25211E]">{film.title}</h2>
                <p className="text-xs text-[#5C534B]">
                  Creator: <strong className="text-[#25211E]">{film.creator?.display_name ?? 'Unknown'}</strong> · Dir. {film.director} ·{' '}
                  {film.language?.name ?? ''} · {film.genre?.name ?? ''} · {formatDuration(film.duration_seconds)} ·{' '}
                  {film.file_size_bytes ? formatBytes(film.file_size_bytes) : '—'} · {formatRelativeDate(film.created_at)}
                </p>

                {film.status === 'removed' && film.removed_reason && (
                  <p className="mt-1.5 text-xs text-[#8C2F39]">Removal reason: {film.removed_reason}</p>
                )}

                <div className="mt-2.5 flex flex-wrap gap-4 font-mono text-[11px] text-[#766D65]">
                  <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5 text-[#873B45]" /> {formatCompactNumber(film.views_count)}</span>
                  <span className="inline-flex items-center gap-1"><Heart className="h-3.5 w-3.5 text-[#873B45]" /> {formatCompactNumber(film.likes_count)}</span>
                  <span className="inline-flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5 text-[#873B45]" /> {formatCompactNumber(film.comments_count)}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 sm:flex-col sm:items-end">
                <button
                  type="button"
                  onClick={() => setPlayerFilm(film)}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-[#CBBCAE] bg-[#FFFCF7] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#25211E] hover:border-[#873B45] hover:text-[#873B45]"
                >
                  <Play className="h-3.5 w-3.5" /> Play &amp; Verify
                </button>
                {film.status === 'removed' ? (
                  <button
                    type="button"
                    disabled={film.processing_status !== 'ready' || !film.hls_playback_url}
                    onClick={() => handleRestore(film)}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#C3D6CA] bg-[#E8F0EB] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#2F5D46] disabled:opacity-45"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setRemoveTarget(film);
                      setRemoveReason('');
                      setDeleteMuxAsset(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#DFBDC2] bg-[#F2E4E6] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#8C2F39] hover:bg-[#8C2F39] hover:text-[#FFFCF7]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove / Unpublish
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {playerFilm && (
        <AdminVideoPlayerModal
          title={playerFilm.title}
          hlsUrl={playerFilm.hls_playback_url}
          posterUrl={playerFilm.thumbnail_url || playerFilm.poster_url}
          onClose={() => setPlayerFilm(null)}
        />
      )}

      {removeTarget && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#25211E]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setRemoveTarget(null)}
        >
          <form
            onSubmit={handleConfirmRemove}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-md border border-[#DED3C6] bg-[#FFFCF7] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#DED3C6] pb-3">
              <h3 className="font-serif text-2xl font-medium text-[#25211E]">Remove &ldquo;{removeTarget.title}&rdquo;</h3>
              <button type="button" onClick={() => setRemoveTarget(null)} className="rounded-full p-1 text-[#766D65] hover:bg-[#EDE4D8]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-3 text-sm text-[#5C534B]">
              Removes the film immediately from public Viewer listings and notifies the creator. An audit record is preserved.
            </p>
            <div className="mt-4 space-y-4">
              <div>
                <label className="cine-label">Moderation Reason *</label>
                <textarea
                  required
                  rows={3}
                  value={removeReason}
                  onChange={(e) => setRemoveReason(e.target.value)}
                  placeholder="Describe the policy or copyright violation..."
                  className="cine-input resize-none"
                />
              </div>
              <label className="flex items-start gap-2.5 rounded-sm border border-[#DED3C6] bg-[#F5F0E8] p-3 text-xs text-[#5C534B]">
                <input
                  type="checkbox"
                  checked={deleteMuxAsset}
                  onChange={(e) => setDeleteMuxAsset(e.target.checked)}
                  className="mt-0.5 accent-[#8C2F39]"
                />
                <span>
                  Also permanently delete the Mux video file and release the creator&rsquo;s storage quota (cannot be restored later).
                </span>
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setRemoveTarget(null)} className="rounded-sm border border-[#CBBCAE] px-4 py-2 text-xs font-medium uppercase text-[#5C534B]">
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-sm bg-[#8C2F39] px-5 py-2 text-xs font-semibold uppercase text-[#FFFCF7] hover:bg-[#6E232B] disabled:opacity-50"
              >
                {busy ? 'Removing...' : 'Confirm Removal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
