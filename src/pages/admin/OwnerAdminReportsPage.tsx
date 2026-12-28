import { useCallback, useEffect, useState } from 'react';
import { Play, CheckCircle2, XCircle, Eye, Trash2 } from 'lucide-react';
import {
  adminRemoveFilm,
  fetchAdminReports,
  updateAdminReport,
  type AdminReportItem,
} from '../../services/adminService';
import { useToast } from '../../contexts/ToastContext';
import { AdminVideoPlayerModal } from '../../components/AdminVideoPlayerModal';
import { EmptyState } from '../../components/EmptyState';
import { DashboardSkeleton } from '../../components/Skeletons';
import { formatRelativeDate, getErrorMessage } from '../../lib/format';

export function OwnerAdminReportsPage() {
  const { success, error: showError } = useToast();
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [playerReport, setPlayerReport] = useState<AdminReportItem | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    fetchAdminReports()
      .then((res) => setReports(res.reports))
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [showError]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatus = async (report: AdminReportItem, status: 'reviewing' | 'dismissed' | 'resolved') => {
    setBusyId(report.id);
    try {
      await updateAdminReport(report.id, status, notes[report.id] ?? report.moderation_note ?? undefined);
      success(`Report marked as ${status}.`);
      load();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveFilmFromReport = async (report: AdminReportItem) => {
    if (!report.film) return;
    setBusyId(report.id);
    try {
      const note = notes[report.id]?.trim() || `Removed following report: ${report.reason}`;
      await adminRemoveFilm(report.film.id, note, false);
      await updateAdminReport(report.id, 'resolved', note);
      success(`"${report.film.title}" unpublished and report resolved.`);
      load();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <div className="border-b border-[#DED3C6] pb-6">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
          Trust &amp; Safety
        </p>
        <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[46px]">
          Reports &amp; Moderation
        </h1>
        <p className="mt-1 text-sm text-[#5C534B]">
          Reported films are never removed automatically. Verify each claim directly before dismissing or unpublishing content.
        </p>
      </div>

      {reports.length === 0 ? (
        <EmptyState
          title="No viewer reports"
          description="Any copyright, inappropriate content, spam, or playback reports submitted by viewers will appear here."
        />
      ) : (
        <div className="space-y-4">
          {reports.map((r) => (
            <article key={r.id} className="cv-card space-y-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.12em] ${
                      r.status === 'open'
                        ? 'border-[#DFBDC2] bg-[#F2E4E6] text-[#8C2F39]'
                        : r.status === 'reviewing'
                        ? 'border-[#E3CFAF] bg-[#F6ECDC] text-[#8A5A19]'
                        : 'border-[#C3D6CA] bg-[#E8F0EB] text-[#2F5D46]'
                    }`}>
                      {r.status}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#873B45]">
                      {r.reason.replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono text-[10px] text-[#766D65]">
                      {formatRelativeDate(r.created_at)}
                    </span>
                  </div>
                  <h2 className="mt-2 font-serif text-2xl font-medium text-[#25211E]">
                    {r.film?.title ?? 'Deleted Film'}
                  </h2>
                  <p className="text-xs text-[#5C534B]">
                    Creator: {r.film?.creator?.display_name ?? '—'} · Reported by:{' '}
                    {r.reporter?.full_name || r.reporter?.email || 'Viewer'}
                  </p>
                  {r.details && (
                    <p className="mt-2 rounded-sm border border-[#DED3C6] bg-[#F5F0E8] px-3.5 py-2.5 text-sm text-[#25211E]">
                      {r.details}
                    </p>
                  )}
                </div>

                {r.film && (
                  <button
                    type="button"
                    onClick={() => setPlayerReport(r)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-[#CBBCAE] bg-[#FFFCF7] px-3.5 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#25211E] hover:border-[#873B45] hover:text-[#873B45]"
                  >
                    <Play className="h-3.5 w-3.5" /> Watch &amp; Verify
                  </button>
                )}
              </div>

              <div className="space-y-3 border-t border-[#DED3C6] pt-4">
                <input
                  type="text"
                  value={notes[r.id] ?? r.moderation_note ?? ''}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  placeholder="Add moderation note..."
                  className="cine-input"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => handleStatus(r, 'reviewing')}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#E3CFAF] bg-[#F6ECDC] px-3 py-1.5 font-mono text-[10px] font-medium uppercase text-[#8A5A19] disabled:opacity-50"
                  >
                    <Eye className="h-3.5 w-3.5" /> Mark Reviewing
                  </button>
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => handleStatus(r, 'dismissed')}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#DED3C6] bg-[#F5F0E8] px-3 py-1.5 font-mono text-[10px] font-medium uppercase text-[#5C534B] disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Dismiss
                  </button>
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => handleStatus(r, 'resolved')}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#C3D6CA] bg-[#E8F0EB] px-3 py-1.5 font-mono text-[10px] font-medium uppercase text-[#2F5D46] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Mark Resolved
                  </button>
                  {r.film && r.film.status !== 'removed' && (
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => handleRemoveFilmFromReport(r)}
                      className="inline-flex items-center gap-1.5 rounded-sm bg-[#8C2F39] px-3.5 py-1.5 font-mono text-[10px] font-medium uppercase text-[#FFFCF7] hover:bg-[#6E232B] disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove Film &amp; Resolve
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {playerReport?.film && (
        <AdminVideoPlayerModal
          title={playerReport.film.title}
          hlsUrl={playerReport.film.hls_playback_url}
          posterUrl={playerReport.film.poster_url}
          onClose={() => setPlayerReport(null)}
        />
      )}
    </div>
  );
}
