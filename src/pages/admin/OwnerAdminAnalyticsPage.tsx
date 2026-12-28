import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchAdminAnalytics, type AdminAnalyticsResponse } from '../../services/adminService';
import { useToast } from '../../contexts/ToastContext';
import { DashboardSkeleton } from '../../components/Skeletons';
import { EmptyState } from '../../components/EmptyState';
import { formatBytes, formatCompactNumber, formatWatchHours, getErrorMessage } from '../../lib/format';

const RANGES = [
  { label: '7 Days', days: 7 },
  { label: '30 Days', days: 30 },
  { label: '90 Days', days: 90 },
  { label: 'All Time', days: 0 },
];

export function OwnerAdminAnalyticsPage() {
  const { error: showError } = useToast();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<AdminAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchAdminAnalytics(days)
      .then((res) => setData(res))
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [days, showError]);

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DED3C6] pb-6">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
            Platform Telemetry
          </p>
          <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[46px]">
            Analytics &amp; Storage
          </h1>
        </div>
        <div className="flex gap-1.5">
          {RANGES.map((r) => (
            <button
              key={r.label}
              type="button"
              onClick={() => setDays(r.days)}
              className={`rounded-full px-3.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] ${
                days === r.days
                  ? 'bg-[#873B45] text-[#FFFCF7]'
                  : 'border border-[#DED3C6] bg-[#FFFCF7] text-[#5C534B] hover:border-[#873B45] hover:text-[#873B45]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {!data ? (
        <EmptyState title="No analytics available" description="Real playback telemetry appears here once viewers stream films." />
      ) : (
        <>
          <section className="cv-card p-6">
            <h2 className="mb-5 font-serif text-2xl font-medium text-[#25211E]">Daily Playback Views</h2>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.daily} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ownerViewsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#873B45" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#873B45" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DACB" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#766D65' }} tickFormatter={(v) => String(v).slice(5)} stroke="#DED3C6" />
                  <YAxis tick={{ fontSize: 10, fill: '#766D65' }} allowDecimals={false} stroke="#DED3C6" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFCF7',
                      border: '1px solid #DED3C6',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                  <Area type="monotone" dataKey="views" name="Views" stroke="#873B45" strokeWidth={2} fill="url(#ownerViewsFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-12">
            <section className="cv-card overflow-x-auto p-6 lg:col-span-7">
              <h2 className="mb-4 font-serif text-2xl font-medium text-[#25211E]">Top Films</h2>
              {data.top_films.length === 0 ? (
                <EmptyState compact title="No films yet" description="Uploaded films and their engagement will appear here." />
              ) : (
                <table className="w-full min-w-[500px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DED3C6] font-mono text-[10px] uppercase tracking-[0.12em] text-[#766D65]">
                      <th className="pb-2.5">Title</th>
                      <th className="pb-2.5">Views</th>
                      <th className="pb-2.5">Completed</th>
                      <th className="pb-2.5">Watch Time</th>
                      <th className="pb-2.5 text-right">Likes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DED3C6]">
                    {data.top_films.map((f) => (
                      <tr key={f.id}>
                        <td className="py-3">
                          <p className="font-semibold text-[#25211E]">{f.title}</p>
                          <p className="text-[11px] text-[#766D65]">{f.creator_name}</p>
                        </td>
                        <td className="py-3 font-mono">{formatCompactNumber(f.views_count)}</td>
                        <td className="py-3 font-mono">{f.completed_views_count ?? 0}</td>
                        <td className="py-3 font-mono">{formatWatchHours(f.watch_time_seconds)}</td>
                        <td className="py-3 text-right font-mono">{f.likes_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="cv-card overflow-x-auto p-6 lg:col-span-5">
              <h2 className="mb-4 font-serif text-2xl font-medium text-[#25211E]">Creator Storage Usage</h2>
              {data.top_creators.length === 0 ? (
                <EmptyState compact title="No creators yet" description="Storage usage by creator appears here." />
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DED3C6] font-mono text-[10px] uppercase tracking-[0.12em] text-[#766D65]">
                      <th className="pb-2.5">Creator</th>
                      <th className="pb-2.5">Films</th>
                      <th className="pb-2.5 text-right">Storage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DED3C6]">
                    {data.top_creators.map((c) => (
                      <tr key={c.name}>
                        <td className="py-3 font-semibold text-[#25211E]">{c.name}</td>
                        <td className="py-3 font-mono">{c.films}</td>
                        <td className="py-3 text-right font-mono text-[#873B45]">{formatBytes(c.bytes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
