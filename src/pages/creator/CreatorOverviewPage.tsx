import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Film,
  CheckCircle2,
  Clock,
  XCircle,
  Eye,
  Timer,
  Upload,
  ArrowUpRight,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchCreatorFilms,
  fetchCreatorNotifications,
  fetchCreatorQuotaSummary,
} from '../../services/creatorService';
import type { FilmWithRelations, NotificationItem, QuotaSummary } from '../../types/database';
import { DashboardSkeleton } from '../../components/Skeletons';
import { EmptyState } from '../../components/EmptyState';
import { VideoConfigBanner } from '../../components/VideoConfigBanner';
import { PageTransition } from '../../components/MotionPrimitives';
import {
  formatCompactNumber,
  formatRelativeDate,
  formatWatchHours,
  getErrorMessage,
} from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';

export function CreatorOverviewPage() {
  const { user, creatorProfile } = useAuth();
  const { error: showError } = useToast();
  const [films, setFilms] = useState<FilmWithRelations[]>([]);
  const [quota, setQuota] = useState<QuotaSummary | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    Promise.all([
      fetchCreatorFilms(user.id),
      fetchCreatorQuotaSummary(),
      fetchCreatorNotifications(user.id),
    ])
      .then(([f, q, n]) => {
        if (!active) return;
        setFilms(f);
        setQuota(q);
        setNotifications(n);
      })
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, showError]);

  if (loading) return <DashboardSkeleton />;

  const totalUploaded = films.length;
  const publishedCount = films.filter((f) => f.status === 'approved').length;
  const processingCount = films.filter(
    (f) => f.status === 'pending' || f.processing_status === 'processing' || f.processing_status === 'uploading'
  ).length;
  const totalCompleted = films.reduce((sum, f) => sum + Number(f.completed_views_count || 0), 0);
  const totalViews = films.reduce((sum, f) => sum + Number(f.views_count || 0), 0);
  const totalWatchSeconds = films.reduce((sum, f) => sum + Number(f.watch_time_seconds || 0), 0);

  const usedBytes = quota?.storage?.total_bytes ?? 0;
  const limitBytes = quota?.storage?.limit_bytes ?? 200 * 1024 * 1024;
  const remainingBytes = quota?.storage?.remaining_bytes ?? Math.max(0, limitBytes - usedBytes);
  const quotaPct = Math.min(100, Math.round((usedBytes / Math.max(1, limitBytes)) * 100));

  const kpis = [
    { label: 'Total Films', value: totalUploaded, icon: Film, tone: 'text-[#25211E]', badge: 'bg-[#EDE4D8] text-[#5C534B]' },
    { label: 'Published Live', value: publishedCount, icon: CheckCircle2, tone: 'text-[#2F5D46]', badge: 'bg-[#E8F0EB] text-[#2F5D46]' },
    { label: 'Processing', value: processingCount, icon: Clock, tone: 'text-[#8A5A19]', badge: 'bg-[#F6ECDC] text-[#8A5A19]' },
    { label: 'Completed Views', value: formatCompactNumber(totalCompleted), icon: XCircle, tone: 'text-[#873B45]', badge: 'bg-[#F2E4E6] text-[#873B45]' },
    { label: 'Total Views', value: formatCompactNumber(totalViews), icon: Eye, tone: 'text-[#25211E]', badge: 'bg-[#F6EAE4] text-[#BD8068]' },
    { label: 'Total Watch Time', value: formatWatchHours(totalWatchSeconds), icon: Timer, tone: 'text-[#25211E]', badge: 'bg-[#F6EAE4] text-[#BD8068]' },
  ];

  return (
    <PageTransition className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DED3C6] pb-6">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
            Welcome Back
          </p>
          <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[48px]">
            {creatorProfile?.display_name}
          </h1>
          <p className="mt-1.5 text-[16px] text-[#766D65]">
            Here is the live status of your catalog, uploads, and audience screenings.
          </p>
        </div>
        <Link
          to="/creator/upload"
          className="inline-flex items-center gap-2 rounded-md bg-[#873B45] px-6 py-3 text-sm font-semibold text-[#FFFCF7] transition-colors hover:bg-[#6E2E37]"
        >
          <Upload className="h-4 w-4" />
          <span>Upload New Film</span>
        </Link>
      </div>

      <VideoConfigBanner />

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 lg:grid-cols-3">
        {kpis.map(({ label, value, icon: Icon, tone, badge }) => (
          <div key={label} className="cv-card p-5">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#766D65]">
                {label}
              </span>
              <span className={`flex h-8 w-8 items-center justify-center rounded-full ${badge}`}>
                <Icon className="h-4 w-4" strokeWidth={1.7} />
              </span>
            </div>
            <p className={`mt-4 font-serif text-4xl font-medium ${tone}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Quota + Recent Activity / Uploads */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="cv-card p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">
              Video Storage Quota
            </p>
            <span className="rounded-full border border-[#DED3C6] bg-[#F5F0E8] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase text-[#25211E]">
              Unlimited Videos
            </span>
          </div>

          <div className="mt-5 flex items-baseline justify-between gap-2">
            <p className="font-serif text-4xl font-medium text-[#25211E]">
              {Math.round((usedBytes / (1024 * 1024)) * 10) / 10} MB{' '}
              <span className="text-xl text-[#9A8F84]">/ {Math.round(limitBytes / (1024 * 1024))} MB</span>
            </p>
            <span className="font-mono text-xs text-[#5C534B]">
              {Math.round((remainingBytes / (1024 * 1024)) * 10) / 10} MB left
            </span>
          </div>

          <div className="mt-4 h-2 w-full rounded-full bg-[#DED3C6]">
            <div className="h-full rounded-full bg-[#873B45] transition-all duration-500" style={{ width: `${quotaPct}%` }} />
          </div>

          <div className="mt-6 space-y-2.5 border-t border-[#DED3C6] pt-4 text-xs text-[#5C534B]">
            <div className="flex justify-between">
              <span>Max duration per video</span>
              <span className="font-mono font-medium text-[#25211E]">
                {Math.round((quota?.storage?.max_duration_seconds ?? 1200) / 60)} min
              </span>
            </div>
            <div className="flex justify-between">
              <span>Total video storage</span>
              <span className="font-mono font-medium text-[#25211E]">
                {Math.round(limitBytes / (1024 * 1024))} MB
              </span>
            </div>
            <div className="flex justify-between">
              <span>Number of videos</span>
              <span className="font-mono font-medium text-[#25211E]">Unlimited within quota</span>
            </div>
          </div>

          <Link
            to="/creator/upload"
            className="mt-6 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#CBBCAE] bg-[#FFFCF7] py-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#25211E] transition-colors hover:border-[#873B45] hover:text-[#873B45]"
          >
            <span>Open Upload Studio</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Recent Uploads & Activity */}
        <div className="cv-card p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between border-b border-[#DED3C6] pb-3.5">
            <div>
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">
                Studio Activity
              </p>
              <h2 className="mt-0.5 font-serif text-2xl font-medium text-[#25211E]">Recent Uploads &amp; Updates</h2>
            </div>
            <Link
              to="/creator/films"
              className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#5C534B] hover:text-[#873B45]"
            >
              Manage Films →
            </Link>
          </div>

          {notifications.length === 0 && films.length === 0 ? (
            <EmptyState
              compact
              title="No studio activity yet"
              description="Upload your first short film to begin tracking review status, encoding progress, and viewer engagement."
            />
          ) : (
            <div className="divide-y divide-[#DED3C6]">
              {notifications.slice(0, 5).map((n) => (
                <div key={n.id} className="flex items-start justify-between gap-4 py-3.5">
                  <div>
                    <p className="text-sm font-semibold text-[#25211E]">{n.title}</p>
                    <p className="mt-0.5 text-xs text-[#5C534B]">{n.message}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-[#766D65]">
                    {formatRelativeDate(n.created_at)}
                  </span>
                </div>
              ))}
              {films.slice(0, 4).map((f) => (
                <Link
                  key={f.id}
                  to="/creator/films"
                  className="flex items-center justify-between gap-4 py-3.5 transition-colors hover:bg-[#F5F0E8]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-12 w-9 shrink-0 overflow-hidden rounded-sm border border-[#DED3C6] bg-[#EDE4D8]">
                      {f.poster_url && <img src={f.poster_url} alt="" className="h-full w-full object-cover" />}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#25211E]">{f.title}</p>
                      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#766D65]">
                        Approval: <span className="font-semibold text-[#873B45]">{f.status}</span> · Video: {f.processing_status}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-[#766D65]">
                    {formatRelativeDate(f.created_at)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  );
}
