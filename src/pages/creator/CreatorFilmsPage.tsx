import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Film,
  Edit3,
  Trash2,
  Eye,
  Upload,
  ExternalLink,
  X,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  deleteCreatorFilm,
  fetchCreatorFilms,
  fetchCreatorQuotaSummary,
  updateFilmRecord,
} from '../../services/creatorService';
import { uploadStorageAsset } from '../../lib/supabase';
import { syncFilmVideoStatus } from '../../lib/videoUpload';
import type { FilmStatus, FilmWithRelations, QuotaSummary } from '../../types/database';
import { EmptyState } from '../../components/EmptyState';
import { DashboardSkeleton } from '../../components/Skeletons';
import { VideoConfigBanner } from '../../components/VideoConfigBanner';
import { PageTransition } from '../../components/MotionPrimitives';
import {
  formatCompactNumber,
  formatDuration,
  formatRelativeDate,
  getErrorMessage,
} from '../../lib/format';

const STATUS_STYLE: Record<FilmStatus, string> = {
  approved: 'border-[#C3D6CA] text-[#2F5D46] bg-[#E8F0EB]',
  pending: 'border-[#E3CFAF] text-[#8A5A19] bg-[#F6ECDC]',
  rejected: 'border-[#DFBDC2] text-[#8C2F39] bg-[#F2E4E6]',
  removed: 'border-[#DFBDC2] text-[#8C2F39] bg-[#F2E4E6]',
  draft: 'border-[#D7CABA] text-[#5C534B] bg-[#ECE4D9]',
};

const STATUS_LABEL: Record<FilmStatus, string> = {
  approved: 'Published',
  pending: 'Pending Review',
  rejected: 'Rejected',
  removed: 'Removed',
  draft: 'Draft',
};

export function CreatorFilmsPage() {
  const { user } = useAuth();
  const { success, error: showError } = useToast();
  const [films, setFilms] = useState<FilmWithRelations[]>([]);
  const [quota, setQuota] = useState<QuotaSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | FilmStatus>('all');

  const [editing, setEditing] = useState<FilmWithRelations | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTagline, setEditTagline] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editDirector, setEditDirector] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<FilmWithRelations | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const handleSyncVideo = async (film: FilmWithRelations) => {
    setSyncingId(film.id);
    try {
      const res = await syncFilmVideoStatus(film.id);
      setFilms((prev) =>
        prev.map((f) =>
          f.id === film.id
            ? {
                ...f,
                status: (res.status as FilmStatus | undefined) ?? f.status,
                processing_status: res.processing_status,
                processing_error: res.processing_error ?? null,
                video_processing_progress: res.video_processing_progress ?? f.video_processing_progress,
                video_upload_id: res.video_upload_id ?? f.video_upload_id,
                video_asset_id: res.video_asset_id ?? f.video_asset_id,
                video_playback_id: res.video_playback_id ?? f.video_playback_id,
                hls_playback_url: res.hls_playback_url ?? f.hls_playback_url,
                duration_seconds: res.duration_seconds ?? f.duration_seconds,
              }
            : f
        )
      );
      if (res.status === 'approved') {
        success(`"${film.title}" is verified and now live on Cineverse!`);
      } else {
        success(
          res.ready
            ? `"${film.title}" is ready to publish!`
            : `Processing status: ${res.processing_status} (${Math.round(res.video_processing_progress ?? 0)}%).`
        );
      }
      fetchCreatorQuotaSummary().then(setQuota).catch(() => {});
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSyncingId(null);
    }
  };

  const loadFilms = () => {
    if (!user) return;
    setLoading(true);
    Promise.all([fetchCreatorFilms(user.id), fetchCreatorQuotaSummary().catch(() => null)])
      .then(([res, q]) => {
        setFilms(res);
        setQuota(q);
      })
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadFilms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const openEdit = (film: FilmWithRelations) => {
    setEditing(film);
    setEditTitle(film.title);
    setEditTagline(film.tagline ?? '');
    setEditDescription(film.description);
    setEditDirector(film.director);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    try {
      const updated = await updateFilmRecord(editing.id, {
        title: editTitle.trim(),
        tagline: editTagline.trim() || null,
        description: editDescription.trim(),
        director: editDirector.trim(),
      });
      setFilms((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      setEditing(null);
      success('Film metadata updated.');
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleReplacePoster = async (film: FilmWithRelations, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    try {
      const up = await uploadStorageAsset('posters', user.id, file, `poster-${film.id.slice(0, 6)}`);
      const updated = await updateFilmRecord(film.id, {
        poster_url: up.publicUrl,
        poster_path: up.path,
      });
      setFilms((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      success('Poster replaced.');
    } catch (err) {
      showError(getErrorMessage(err));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCreatorFilm(deleteTarget.id);
      setFilms((prev) => prev.filter((f) => f.id !== deleteTarget.id));
      setDeleteTarget(null);
      fetchCreatorQuotaSummary().then(setQuota).catch(() => {});
      success('Film deleted and storage space released.');
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const visible = filter === 'all' ? films : films.filter((f) => f.status === filter);

  if (loading) return <DashboardSkeleton />;

  return (
    <PageTransition className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DED3C6] pb-6">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
            Catalog Management
          </p>
          <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[48px]">My Films</h1>
        </div>
        <Link
          to="/creator/upload"
          className="inline-flex items-center gap-2 rounded-md bg-[#873B45] px-6 py-3 text-sm font-semibold text-[#FFFCF7] hover:bg-[#6E2E37]"
        >
          <Upload className="h-4 w-4" />
          <span>Upload Film</span>
        </Link>
      </div>

      <VideoConfigBanner />

      {/* Storage Usage Indicator */}
      {quota?.storage && (
        <div className="cv-card flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#873B45]">
              Creator Video Storage
            </p>
            <p className="mt-1 font-serif text-2xl font-medium text-[#25211E]">
              Storage Used: {Math.round((quota.storage.total_bytes / (1024 * 1024)) * 10) / 10} MB /{' '}
              {Math.round(quota.storage.limit_bytes / (1024 * 1024))} MB
            </p>
            <p className="mt-0.5 text-xs text-[#766D65]">
              {Math.max(0, Math.round((quota.storage.remaining_bytes / (1024 * 1024)) * 10) / 10)} MB available · Max{' '}
              {Math.round(quota.storage.max_duration_seconds / 60)} min per video · Unlimited videos within quota.
            </p>
          </div>
          <div className="w-full max-w-xs">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EDE4D8]">
              <div
                className={`h-full rounded-full transition-all ${
                  quota.storage.remaining_bytes <= 0 ? 'bg-[#8C2F39]' : 'bg-[#873B45]'
                }`}
                style={{
                  width: `${Math.min(100, (quota.storage.total_bytes / Math.max(1, quota.storage.limit_bytes)) * 100)}%`,
                }}
              />
            </div>
            <p className="mt-1.5 text-right font-mono text-[10px] text-[#766D65]">
              {quota.storage.remaining_bytes <= 0
                ? 'Storage full — delete a video to upload more'
                : 'Deleting a film releases its storage immediately'}
            </p>
          </div>
        </div>
      )}

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(['all', 'approved', 'pending', 'rejected', 'removed', 'draft'] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilter(status)}
            className={`rounded-full px-3.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] transition-colors ${
              filter === status
                ? 'bg-[#25211E] text-[#FFFCF7]'
                : 'border border-[#DED3C6] bg-[#FFFCF7] text-[#5C534B] hover:border-[#873B45] hover:text-[#873B45]'
            }`}
          >
            {status === 'all' ? 'All' : STATUS_LABEL[status]} (
            {status === 'all' ? films.length : films.filter((f) => f.status === status).length})
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Film className="h-5 w-5" />}
          title={filter === 'all' ? 'No films uploaded yet' : `No ${STATUS_LABEL[filter].toLowerCase()} films`}
          description="Only approved films appear publicly on the viewer website. Submit your first short film from the Upload Studio."
          action={
            <Link
              to="/creator/upload"
              className="rounded-sm bg-[#873B45] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7]"
            >
              Upload Your First Film
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {visible.map((film) => (
            <article
              key={film.id}
              className="cv-card flex flex-col gap-5 p-4 sm:flex-row sm:items-center sm:p-5"
            >
              <div className="relative h-32 w-22 shrink-0 overflow-hidden rounded-sm border border-[#DED3C6] bg-[#EDE4D8]">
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
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.12em] ${STATUS_STYLE[film.status]}`}
                  >
                    {STATUS_LABEL[film.status]}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.12em] ${
                      film.processing_status === 'ready'
                        ? 'border-[#C3D6CA] bg-[#E8F0EB] text-[#2F5D46]'
                        : film.processing_status === 'failed'
                        ? 'border-[#DFBDC2] bg-[#F2E4E6] text-[#8C2F39]'
                        : 'border-[#E3CFAF] bg-[#F6ECDC] text-[#8A5A19]'
                    }`}
                  >
                    Video: {film.processing_status}
                    {film.processing_status === 'processing' && film.video_processing_progress > 0
                      ? ` (${Math.round(film.video_processing_progress)}%)`
                      : ''}
                  </span>
                  {(film.video_asset_id || film.video_upload_id) && (
                    <span className="rounded-sm border border-[#DED3C6] bg-[#F5F0E8] px-2 py-0.5 font-mono text-[9px] text-[#766D65]">
                      {film.video_asset_id
                        ? `Asset: ${film.video_asset_id.slice(0, 12)}…`
                        : `Upload: ${film.video_upload_id!.slice(0, 12)}…`}
                    </span>
                  )}
                </div>

                <h2 className="mt-2 truncate font-serif text-2xl font-medium text-[#25211E]">{film.title}</h2>
                <p className="text-xs text-[#5C534B]">
                  Dir. {film.director} · {film.language?.name ?? ''} · {film.genre?.name ?? ''} ·{' '}
                  {formatDuration(film.duration_seconds)} · Uploaded {formatRelativeDate(film.created_at)}
                </p>

                {film.status === 'rejected' && film.rejection_reason && (
                  <p className="mt-2 text-xs text-[#8C2F39]">Reason: {film.rejection_reason}</p>
                )}

                {film.status === 'removed' && (
                  <p className="mt-2 text-xs text-[#8C2F39]">
                    Removed by moderation{film.removed_reason ? `: ${film.removed_reason}` : '.'}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-5 font-mono text-[11px] text-[#766D65]">
                  <span className="inline-flex items-center gap-1 font-medium text-[#25211E]">
                    <Eye className="h-3.5 w-3.5 text-[#873B45]" />
                    {formatCompactNumber(film.views_count)} views
                  </span>
                  <span>Likes: {formatCompactNumber(film.likes_count)}</span>
                  <span>Completion: {Number(film.completion_rate).toFixed(0)}%</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 sm:flex-col sm:items-end">
                <div className="flex flex-wrap gap-2">
                  {(film.status === 'draft' || film.status === 'rejected') && (
                    <Link
                      to={`/creator/upload?filmId=${film.id}`}
                      className="inline-flex items-center gap-1.5 rounded-sm bg-[#873B45] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#FFFCF7] hover:bg-[#6E2E37]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {film.video_asset_id || film.video_upload_id ? 'Resume / Submit' : 'Upload Video'}
                    </Link>
                  )}
                  {(film.video_asset_id || film.video_upload_id) && film.processing_status !== 'ready' && (
                    <button
                      type="button"
                      disabled={syncingId === film.id}
                      onClick={() => handleSyncVideo(film)}
                      className="inline-flex items-center gap-1.5 rounded-sm border border-[#E3CFAF] bg-[#F6ECDC] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#8A5A19] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncingId === film.id ? 'animate-spin' : ''}`} />
                      Status
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(film)}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#CBBCAE] bg-[#FFFCF7] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#25211E] hover:border-[#873B45] hover:text-[#873B45]"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-[#CBBCAE] bg-[#FFFCF7] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#25211E] hover:border-[#873B45] hover:text-[#873B45]">
                    <ImageIcon className="h-3.5 w-3.5" /> Poster
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleReplacePoster(film, e)}
                    />
                  </label>
                </div>

                <div className="flex gap-2">
                  <Link
                    to={`/film/${film.id}`}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#DED3C6] bg-[#F5F0E8] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#5C534B] hover:text-[#25211E]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Preview
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(film)}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#DFBDC2] bg-[#F2E4E6] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#8C2F39] hover:bg-[#8C2F39] hover:text-[#FFFCF7]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#25211E]/40 p-4 backdrop-blur-[2px]"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-md border border-[#DED3C6] bg-[#FFFCF7] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#DED3C6] pb-3">
              <h3 className="font-serif text-2xl font-medium text-[#25211E]">Edit Film Metadata</h3>
              <button type="button" onClick={() => setEditing(null)} className="rounded-full p-1 text-[#766D65] hover:bg-[#EDE4D8]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <label className="cine-label">Title</label>
                <input type="text" required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="cine-input" />
              </div>
              <div>
                <label className="cine-label">Tagline</label>
                <input type="text" value={editTagline} onChange={(e) => setEditTagline(e.target.value)} className="cine-input" />
              </div>
              <div>
                <label className="cine-label">Director</label>
                <input type="text" required value={editDirector} onChange={(e) => setEditDirector(e.target.value)} className="cine-input" />
              </div>
              <div>
                <label className="cine-label">Synopsis</label>
                <textarea rows={4} required value={editDescription} onChange={(e) => setEditDescription(e.target.value)} className="cine-input resize-none" />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setEditing(null)} className="rounded-sm border border-[#CBBCAE] px-4 py-2 text-xs font-medium uppercase text-[#5C534B]">
                Cancel
              </button>
              <button type="submit" disabled={savingEdit} className="rounded-sm bg-[#873B45] px-5 py-2 text-xs font-semibold uppercase text-[#FFFCF7] hover:bg-[#6E2E37] disabled:opacity-50">
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#25211E]/40 p-4 backdrop-blur-[2px]"
          onClick={() => setDeleteTarget(null)}
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-md border border-[#DED3C6] bg-[#FFFCF7] p-6 shadow-2xl">
            <h3 className="font-serif text-2xl font-medium text-[#25211E]">Delete &ldquo;{deleteTarget.title}&rdquo;?</h3>
            <p className="mt-2 text-sm text-[#5C534B]">
              This removes the film record, stored poster artwork, and connected watch data permanently.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-sm border border-[#CBBCAE] px-4 py-2 text-xs font-medium uppercase text-[#5C534B]">
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-sm bg-[#8C2F39] px-5 py-2 text-xs font-semibold uppercase text-[#FFFCF7] hover:bg-[#6E232B] disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
