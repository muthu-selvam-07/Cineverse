import { ensureSupabaseConfigured, supabase } from '../lib/supabase';
import type { FilmStatus, ProcessingStatus, SubscriptionPlan } from '../types/database';
import type { PlatformSettings } from '../config/features';

export interface AdminOverviewStats {
  total_users: number;
  total_viewers: number;
  total_creators: number;
  active_users: number;
  inactive_users: number;
  suspended_users: number;
  new_registrations_7d: number;
  new_registrations_30d: number;
  published_films: number;
  processing_films: number;
  failed_films: number;
  removed_films: number;
  reported_films: number;
  open_reports: number;
  total_views: number;
  total_storage_bytes: number;
}

export interface ModerationLogItem {
  id: string;
  action: string;
  target_type: string;
  target_id: string | null;
  reason: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AdminOverviewResponse {
  active_window_days: number;
  stats: AdminOverviewStats;
  recent_activity: ModerationLogItem[];
}

export interface AdminUserItem {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  country: string | null;
  city: string | null;
  role: string;
  is_creator: boolean;
  creator_display_name: string | null;
  creator_slug: string | null;
  published_films_count: number;
  total_films_count: number;
  storage_used_bytes: number;
  is_active: boolean;
  is_suspended: boolean;
  suspended_at: string | null;
  suspended_reason: string | null;
  created_at: string;
  last_active_at: string | null;
}

export interface AdminFilmItem {
  id: string;
  title: string;
  director: string;
  status: FilmStatus;
  processing_status: ProcessingStatus;
  processing_error: string | null;
  poster_url: string | null;
  thumbnail_url: string | null;
  hls_playback_url: string | null;
  video_asset_id: string | null;
  duration_seconds: number;
  file_size_bytes: number | null;
  views_count: number;
  likes_count: number;
  comments_count: number;
  reports_count: number;
  open_reports_count: number;
  auto_approved?: boolean;
  removed_reason?: string | null;
  removed_at?: string | null;
  created_at: string;
  published_at: string | null;
  creator?: { id: string; display_name: string; slug: string; user_id: string } | null;
  language?: { name: string } | null;
  genre?: { name: string } | null;
}

export interface AdminReportItem {
  id: string;
  film_id: string;
  reason: string;
  details: string | null;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  moderation_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  film?: {
    id: string;
    title: string;
    status: FilmStatus;
    poster_url: string | null;
    hls_playback_url: string | null;
    processing_status: ProcessingStatus;
    creator?: { display_name: string } | null;
  } | null;
  reporter?: { id: string; full_name: string | null; email: string | null } | null;
}

export interface AdminAnalyticsResponse {
  daily: Array<{ day: string; views: number; watch_seconds: number; completed: number }>;
  top_films: Array<{
    id: string;
    title: string;
    creator_name: string;
    status: FilmStatus;
    views_count: number;
    unique_viewers_count: number;
    watch_time_seconds: number;
    completed_views_count: number;
    likes_count: number;
    comments_count: number;
    file_size_bytes: number | null;
  }>;
  top_creators: Array<{ name: string; bytes: number; films: number; views: number }>;
}

async function invokeAdmin<T>(body: Record<string, unknown>): Promise<T> {
  ensureSupabaseConfigured();
  const { data, error } = await supabase.functions.invoke('admin-api', { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    let msg = error.message;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const parsed = await ctx.json();
        if (parsed?.error) msg = String(parsed.error);
      } catch {
        // ignore JSON parse failure
      }
    }
    throw new Error(msg || 'Admin request could not be completed.');
  }
  return data as T;
}

export function fetchAdminOverview() {
  return invokeAdmin<AdminOverviewResponse>({ action: 'overview' });
}

export function fetchAdminUsers(params: { filter?: string; search?: string }) {
  return invokeAdmin<{ users: AdminUserItem[]; active_window_days: number }>({
    action: 'users',
    filter: params.filter ?? 'all',
    search: params.search ?? '',
  });
}

export function toggleAdminUserSuspend(userId: string, suspend: boolean, reason?: string) {
  return invokeAdmin<{ ok: boolean }>({
    action: 'toggle_suspend',
    userId,
    suspend,
    reason: reason ?? null,
  });
}

export function fetchAdminFilms(filter = 'all') {
  return invokeAdmin<{ films: AdminFilmItem[] }>({
    action: 'films',
    filter,
  });
}

export function adminRemoveFilm(filmId: string, reason: string, deleteMuxAsset = false) {
  return invokeAdmin<{ ok: boolean; muxDeleted: boolean }>({
    action: 'remove_film',
    filmId,
    reason,
    deleteMuxAsset,
  });
}

export function adminRestoreFilm(filmId: string, reason?: string) {
  return invokeAdmin<{ ok: boolean }>({
    action: 'restore_film',
    filmId,
    reason: reason ?? 'Restored after moderation review',
  });
}

export function fetchAdminReports() {
  return invokeAdmin<{ reports: AdminReportItem[] }>({ action: 'reports' });
}

export function updateAdminReport(
  reportId: string,
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed',
  moderationNote?: string
) {
  return invokeAdmin<{ ok: boolean }>({
    action: 'update_report',
    reportId,
    status,
    moderationNote: moderationNote ?? null,
  });
}

export function fetchAdminAnalytics(days: number) {
  return invokeAdmin<AdminAnalyticsResponse>({ action: 'analytics', days });
}

export function fetchAdminSettings() {
  return invokeAdmin<{ settings: PlatformSettings; plans: SubscriptionPlan[] }>({ action: 'settings' });
}

export function updateAdminSettings(settings: Partial<PlatformSettings>) {
  return invokeAdmin<{ ok: boolean; settings: PlatformSettings }>({
    action: 'update_settings',
    settings,
  });
}
