import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Clapperboard,
  Film,
  Flag,
  Eye,
  HardDrive,
  UserCheck,
  UserX,
  AlertTriangle,
  Clock,
  Activity,
} from 'lucide-react';
import { fetchAdminOverview, type AdminOverviewResponse } from '../../services/adminService';
import { useToast } from '../../contexts/ToastContext';
import { DashboardSkeleton } from '../../components/Skeletons';
import { EmptyState } from '../../components/EmptyState';
import { formatBytes, formatCompactNumber, formatRelativeDate, getErrorMessage } from '../../lib/format';

const ADMIN_BASE =
  typeof __CINEVERSE_APP_MODE__ !== 'undefined' && __CINEVERSE_APP_MODE__ === 'admin'
    ? ''
    : '/owner-control';

export function OwnerAdminOverviewPage() {
  const { error: showError } = useToast();
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAdminOverview()
      .then((res) => setData(res))
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [showError]);

  if (loading) return <DashboardSkeleton />;
  if (!data) {
    return (
      <EmptyState
        title="Unable to load platform overview"
        description="Check your connection or owner permissions and refresh this page."
      />
    );
  }

  const { stats, active_window_days, recent_activity } = data;

  const cards = [
    { label: 'Total Users', value: stats.total_users, icon: Users, sub: `${stats.new_registrations_7d} new (7d) · ${stats.new_registrations_30d} (30d)` },
    { label: 'Viewers', value: stats.total_viewers, icon: Users, sub: 'Audience accounts without studio' },
    { label: 'Creators', value: stats.total_creators, icon: Clapperboard, sub: 'Registered filmmaker accounts' },
    { label: 'Active Users', value: stats.active_users, icon: UserCheck, sub: `Active in last ${active_window_days} days` },
    { label: 'Inactive Users', value: stats.inactive_users, icon: UserX, sub: `No activity in ${active_window_days}+ days or suspended` },
    { label: 'Suspended Accounts', value: stats.suspended_users, icon: AlertTriangle, sub: 'Blocked from uploads & actions' },
    { label: 'Published Films', value: stats.published_films, icon: Film, sub: 'Live on viewer website' },
    { label: 'Pending / Processing', value: stats.processing_films, icon: Clock, sub: `${stats.failed_films} failed · ${stats.removed_films} removed` },
    { label: 'Reported Films', value: stats.reported_films, icon: Flag, sub: `${stats.open_reports} open reports awaiting review` },
    { label: 'Total Views', value: formatCompactNumber(stats.total_views), icon: Eye, sub: 'Verified playback starts' },
    { label: 'Total Video Storage', value: formatBytes(stats.total_storage_bytes), icon: HardDrive, sub: 'Committed Mux video assets' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DED3C6] pb-6">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
            Platform Health &amp; Operations
          </p>
          <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[46px]">
            Owner Overview
          </h1>
        </div>
        <div className="rounded-md border border-[#DED3C6] bg-[#FFFCF7] px-4 py-2 text-right font-mono text-[10px] uppercase tracking-[0.12em] text-[#766D65]">
          <p>Active User Definition</p>
          <p className="mt-0.5 font-semibold text-[#25211E]">Authenticated activity within last {active_window_days} days</p>
        </div>
      </div>

      {/* Live Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="cv-card p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#766D65]">
                  {c.label}
                </p>
                <Icon className="h-4 w-4 text-[#873B45]" strokeWidth={1.7} />
              </div>
              <p className="mt-3 font-serif text-4xl font-medium text-[#25211E]">{c.value}</p>
              <p className="mt-1.5 text-xs text-[#766D65]">{c.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link to={`${ADMIN_BASE}/reports`} className="cv-card flex items-center justify-between p-5 transition-colors hover:border-[#873B45]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#873B45]">Moderation Queue</p>
            <p className="mt-1 font-serif text-2xl font-medium text-[#25211E]">{stats.open_reports} Open Reports</p>
          </div>
          <Flag className="h-6 w-6 text-[#873B45]" strokeWidth={1.6} />
        </Link>
        <Link to={`${ADMIN_BASE}/films`} className="cv-card flex items-center justify-between p-5 transition-colors hover:border-[#873B45]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#873B45]">Catalog Control</p>
            <p className="mt-1 font-serif text-2xl font-medium text-[#25211E]">Manage Films</p>
          </div>
          <Film className="h-6 w-6 text-[#873B45]" strokeWidth={1.6} />
        </Link>
        <Link to={`${ADMIN_BASE}/settings`} className="cv-card flex items-center justify-between p-5 transition-colors hover:border-[#873B45]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#873B45]">Configuration</p>
            <p className="mt-1 font-serif text-2xl font-medium text-[#25211E]">Platform Settings</p>
          </div>
          <Activity className="h-6 w-6 text-[#873B45]" strokeWidth={1.6} />
        </Link>
      </div>

      {/* Recent Moderation & Audit Activity */}
      <section className="cv-card p-6">
        <div className="mb-4 flex items-center justify-between border-b border-[#DED3C6] pb-3">
          <h2 className="font-serif text-2xl font-medium text-[#25211E]">Recent Admin Activity</h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#766D65]">Audit Log</span>
        </div>
        {recent_activity.length === 0 ? (
          <EmptyState
            compact
            title="No moderation actions logged yet"
            description="Suspensions, film removals, report decisions, and setting changes appear here automatically."
          />
        ) : (
          <div className="divide-y divide-[#DED3C6]">
            {recent_activity.map((log) => (
              <div key={log.id} className="flex flex-wrap items-start justify-between gap-2 py-3.5 text-sm">
                <div>
                  <span className="rounded-full bg-[#F2E4E6] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#873B45]">
                    {log.action.replace(/_/g, ' ')}
                  </span>
                  <span className="ml-2 text-[#25211E]">
                    {log.target_type}
                    {log.target_id ? ` · ${log.target_id.slice(0, 8)}…` : ''}
                  </span>
                  {log.reason && <p className="mt-1 text-xs text-[#5C534B]">{log.reason}</p>}
                </div>
                <span className="font-mono text-[10px] text-[#766D65]">
                  {formatRelativeDate(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
