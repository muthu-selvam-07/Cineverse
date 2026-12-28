import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { fetchCreatorAnalytics } from '../../services/creatorService';
import type { CreatorAnalytics } from '../../types/database';
import { DashboardSkeleton } from '../../components/Skeletons';
import { EmptyState } from '../../components/EmptyState';
import { PageTransition } from '../../components/MotionPrimitives';
import {
  formatCompactNumber,
  formatDuration,
  formatWatchHours,
  getErrorMessage,
} from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';

const RANGE_OPTIONS = [
  { label: '7 Days', days: 7 },
  { label: '30 Days', days: 30 },
  { label: '90 Days', days: 90 },
  { label: 'All Time', days: 0 },
];

export function CreatorAnalyticsPage() {
  const { error: showError } = useToast();
  const [days, setDays] = useState(30);
  const [analytics, setAnalytics] = useState<CreatorAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchCreatorAnalytics(days)
      .then((res) => {
        if (active) setAnalytics(res);
      })
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days, showError]);

  if (loading) return <DashboardSkeleton />;

  const totals = analytics?.totals;
  const daily = analytics?.daily ?? [];
  const byFilm = analytics?.by_film ?? [];

  const statCards = [
    { label: 'Film Views', value: formatCompactNumber(totals?.total_views ?? 0) },
    { label: 'Unique Viewers', value: formatCompactNumber(totals?.unique_viewers ?? 0) },
    { label: 'Watch Time', value: formatWatchHours(totals?.total_watch_time_seconds ?? 0) },
    { label: 'Completed Views', value: formatCompactNumber(totals?.completed_views ?? 0) },
    { label: 'Avg Watch Time', value: formatDuration(totals?.avg_watch_duration_seconds ?? 0) },
    { label: 'Likes', value: formatCompactNumber(totals?.total_likes ?? 0) },
    { label: 'Comments', value: formatCompactNumber(totals?.total_comments ?? 0) },
    { label: 'Reviews', value: formatCompactNumber(totals?.total_reviews ?? 0) },
  ];

  const activeRangeLabel = RANGE_OPTIONS.find((r) => r.days === days)?.label ?? '30 Days';

  return (
    <PageTransition className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DED3C6] pb-6">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
            Audience Telemetry
          </p>
          <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[48px]">
            Creator Analytics
          </h1>
          <p className="mt-1 text-sm text-[#766D65]">
            Live metrics computed from real playback sessions, likes, comments, and reviews.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-md border border-[#DED3C6] bg-[#FFFCF7] p-1">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.days}
              type="button"
              onClick={() => setDays(opt.days)}
              className={`rounded-sm px-3.5 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.1em] transition-colors ${
                days === opt.days
                  ? 'bg-[#873B45] text-[#FFFCF7]'
                  : 'text-[#5C534B] hover:text-[#25211E]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 lg:grid-cols-4">
        {statCards.map((s) => (
          <div key={s.label} className="cv-card p-5">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#766D65]">{s.label}</p>
            <p className="mt-3 font-serif text-4xl font-medium text-[#25211E]">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Completion Summary Callout */}
      <div className="cv-card flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <span className="text-sm text-[#5C534B]">
          Average completion rate across {activeRangeLabel.toLowerCase()}:
        </span>
        <span className="font-serif text-3xl font-medium text-[#873B45]">
          {Number(totals?.avg_completion_rate ?? 0).toFixed(1)}%
        </span>
      </div>

      {/* Views Trend Chart */}
      <div className="cv-card p-6">
        <div className="mb-6">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-[#873B45]">
            Daily Screening Activity
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[#25211E]">
            Views · {activeRangeLabel}
          </h2>
        </div>

        {daily.length === 0 || (totals?.total_views ?? 0) === 0 ? (
          <EmptyState
            compact
            icon={<BarChart3 className="h-5 w-5" />}
            title="No playback activity in this period"
            description="Once viewers stream your published films, real daily views, watch time, and completion rates appear here automatically."
          />
        ) : (
          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={daily} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="burgundyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#873B45" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#873B45" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#DED3C6" vertical={false} />
                <XAxis
                  dataKey="day"
                  stroke="#9A8F84"
                  tick={{ fill: '#766D65', fontSize: 11 }}
                  tickFormatter={(val: string) => val.slice(5)}
                />
                <YAxis stroke="#9A8F84" tick={{ fill: '#766D65', fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFCF7',
                    border: '1px solid #DED3C6',
                    borderRadius: '8px',
                    color: '#25211E',
                    fontSize: '13px',
                    boxShadow: '0 8px 24px -8px rgba(37,33,30,0.16)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="views"
                  stroke="#873B45"
                  strokeWidth={2.2}
                  fill="url(#burgundyFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Film-wise Performance Table */}
      <div className="cv-card overflow-hidden">
        <div className="border-b border-[#DED3C6] px-6 py-4">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-[#873B45]">
            Per-Film Breakdown (Lifetime)
          </p>
          <h2 className="mt-0.5 font-serif text-2xl font-medium text-[#25211E]">Film-wise Performance</h2>
        </div>

        {byFilm.length === 0 ? (
          <div className="p-6 text-sm text-[#766D65]">No films uploaded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#DED3C6] bg-[#F5F0E8] font-mono text-[10px] uppercase tracking-[0.12em] text-[#766D65]">
                <tr>
                  <th className="px-6 py-3.5">Title</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Views</th>
                  <th className="px-4 py-3.5 text-right">Unique</th>
                  <th className="px-4 py-3.5 text-right">Watch Time</th>
                  <th className="px-4 py-3.5 text-right">Completed</th>
                  <th className="px-4 py-3.5 text-right">Likes</th>
                  <th className="px-4 py-3.5 text-right">Comments</th>
                  <th className="px-4 py-3.5 text-right">Reviews</th>
                  <th className="px-6 py-3.5 text-right">Completion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED3C6]">
                {byFilm.map((f) => (
                  <tr key={f.id} className="hover:bg-[#F5F0E8]/70">
                    <td className="px-6 py-3.5 font-medium text-[#25211E]">{f.title}</td>
                    <td className="px-4 py-3.5 font-mono text-[11px] uppercase text-[#873B45]">
                      {f.status === 'approved' ? 'Published' : f.status}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-medium text-[#25211E]">{Number(f.views_count).toLocaleString()}</td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#5C534B]">{Number(f.unique_viewers_count).toLocaleString()}</td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#5C534B]">{formatWatchHours(f.watch_time_seconds)}</td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#5C534B]">{Number(f.completed_views_count ?? 0).toLocaleString()}</td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#5C534B]">{Number(f.likes_count).toLocaleString()}</td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#5C534B]">{Number(f.comments_count).toLocaleString()}</td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#5C534B]">{Number(f.ratings_count ?? 0).toLocaleString()}</td>
                    <td className="px-6 py-3.5 text-right font-mono font-semibold text-[#873B45]">{Number(f.completion_rate).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PageTransition>
  );
}
