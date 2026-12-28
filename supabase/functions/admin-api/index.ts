import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { createServiceClient, requireAuthenticatedUser } from '../_shared/clients.ts';

type AdminAction =
  | 'overview'
  | 'users'
  | 'toggle_suspend'
  | 'films'
  | 'remove_film'
  | 'restore_film'
  | 'reports'
  | 'update_report'
  | 'analytics'
  | 'settings'
  | 'update_settings';

Deno.serve(async (req: Request) => {
  const preflight = handleCors(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const { user, error: authErr } = await requireAuthenticatedUser(req);
  if (authErr || !user) {
    return jsonResponse({ error: authErr ?? 'Authentication required.' }, 401);
  }

  const admin = createServiceClient();

  // STRICT SERVER-SIDE ADMIN ALLOWLIST CHECK (never trusts user_metadata or client role)
  const { data: adminRow, error: adminErr } = await admin
    .from('admin_roles')
    .select('user_id, label')
    .eq('user_id', user.id)
    .maybeSingle();

  if (adminErr || !adminRow) {
    return jsonResponse({ error: 'Forbidden. Owner administrator access required.' }, 403);
  }

  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  const action = String(body.action ?? '') as AdminAction;

  // Load platform settings once
  const { data: settingsRow } = await admin.from('platform_settings').select('*').eq('id', 1).maybeSingle();
  const activeWindowDays = Number(settingsRow?.active_user_window_days ?? 7);
  const activeCutoffIso = new Date(Date.now() - activeWindowDays * 24 * 60 * 60 * 1000).toISOString();

  try {
    // -------------------------------------------------------------------------
    // OVERVIEW
    // -------------------------------------------------------------------------
    if (action === 'overview') {
      const [profilesRes, creatorsRes, filmsRes, reportsRes, logsRes, viewsRes] = await Promise.all([
        admin.from('profiles').select('id, role, created_at, last_active_at, is_suspended'),
        admin.from('creator_profiles').select('id, user_id, display_name'),
        admin
          .from('films')
          .select('id, title, status, processing_status, views_count, file_size_bytes, quota_status, video_asset_id, created_at'),
        admin.from('film_reports').select('id, film_id, status'),
        admin
          .from('moderation_logs')
          .select('id, action, target_type, target_id, reason, metadata, created_at')
          .order('created_at', { ascending: false })
          .limit(12),
        admin.from('film_views').select('id', { count: 'exact', head: true }),
      ]);

      const profiles = profilesRes.data ?? [];
      const creatorUserIds = new Set((creatorsRes.data ?? []).map((c) => c.user_id));
      const films = filmsRes.data ?? [];
      const reports = reportsRes.data ?? [];

      const activeCutoffMs = new Date(activeCutoffIso).getTime();
      const sevenDaysMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const thirtyDaysMs = Date.now() - 30 * 24 * 60 * 60 * 1000;

      const totalUsers = profiles.length;
      const totalCreators = creatorUserIds.size;
      const totalViewers = profiles.filter((p) => !creatorUserIds.has(p.id)).length;
      const activeUsers = profiles.filter((p) => !p.is_suspended && p.last_active_at && new Date(p.last_active_at).getTime() >= activeCutoffMs).length;
      const inactiveUsers = Math.max(0, totalUsers - activeUsers);
      const suspendedUsers = profiles.filter((p) => p.is_suspended).length;
      const newReg7d = profiles.filter((p) => new Date(p.created_at).getTime() >= sevenDaysMs).length;
      const newReg30d = profiles.filter((p) => new Date(p.created_at).getTime() >= thirtyDaysMs).length;

      const publishedFilms = films.filter((f) => f.status === 'approved').length;
      const processingFilms = films.filter(
        (f) => f.status === 'pending' || f.processing_status === 'uploading' || f.processing_status === 'processing'
      ).length;
      const failedFilms = films.filter((f) => f.processing_status === 'failed').length;
      const removedFilms = films.filter((f) => f.status === 'removed').length;

      const openReports = reports.filter((r) => r.status === 'open' || r.status === 'reviewing').length;
      const reportedFilmIds = new Set(reports.filter((r) => r.status === 'open' || r.status === 'reviewing').map((r) => r.film_id));

      const totalViews = films.reduce((sum, f) => sum + Number(f.views_count ?? 0), 0);
      const totalStorageBytes = films.reduce((sum, f) => {
        if (f.quota_status === 'committed' && f.video_asset_id && f.processing_status !== 'failed') {
          return sum + Number(f.file_size_bytes ?? 0);
        }
        return sum;
      }, 0);

      return jsonResponse({
        active_window_days: activeWindowDays,
        stats: {
          total_users: totalUsers,
          total_viewers: totalViewers,
          total_creators: totalCreators,
          active_users: activeUsers,
          inactive_users: inactiveUsers,
          suspended_users: suspendedUsers,
          new_registrations_7d: newReg7d,
          new_registrations_30d: newReg30d,
          published_films: publishedFilms,
          processing_films: processingFilms,
          failed_films: failedFilms,
          removed_films: removedFilms,
          reported_films: reportedFilmIds.size,
          open_reports: openReports,
          total_views: totalViews || Number(viewsRes.count ?? 0),
          total_storage_bytes: totalStorageBytes,
        },
        recent_activity: logsRes.data ?? [],
      });
    }

    // -------------------------------------------------------------------------
    // USERS MANAGEMENT
    // -------------------------------------------------------------------------
    if (action === 'users') {
      const search = String(body.search ?? '').trim().toLowerCase();
      const filter = String(body.filter ?? 'all');

      const [profilesRes, creatorsRes, filmsRes] = await Promise.all([
        admin
          .from('profiles')
          .select('id, role, full_name, email, avatar_url, country, state, city, created_at, last_active_at, is_suspended, suspended_at, suspended_reason')
          .order('created_at', { ascending: false }),
        admin.from('creator_profiles').select('id, user_id, display_name, slug, films_count, followers_count'),
        admin.from('films').select('owner_user_id, status, file_size_bytes, quota_status, video_asset_id, processing_status'),
      ]);

      const creatorByUser = new Map((creatorsRes.data ?? []).map((c) => [c.user_id, c]));
      const storageByUser = new Map<string, number>();
      const publishedByUser = new Map<string, number>();
      const totalFilmsByUser = new Map<string, number>();

      for (const f of filmsRes.data ?? []) {
        totalFilmsByUser.set(f.owner_user_id, (totalFilmsByUser.get(f.owner_user_id) ?? 0) + 1);
        if (f.status === 'approved') {
          publishedByUser.set(f.owner_user_id, (publishedByUser.get(f.owner_user_id) ?? 0) + 1);
        }
        if (f.quota_status === 'committed' && f.video_asset_id && f.processing_status !== 'failed') {
          storageByUser.set(f.owner_user_id, (storageByUser.get(f.owner_user_id) ?? 0) + Number(f.file_size_bytes ?? 0));
        }
      }

      const activeCutoffMs = new Date(activeCutoffIso).getTime();

      const items = (profilesRes.data ?? [])
        .map((p) => {
          const creator = creatorByUser.get(p.id) ?? null;
          const isCreator = Boolean(creator);
          const isActive = !p.is_suspended && Boolean(p.last_active_at) && new Date(p.last_active_at).getTime() >= activeCutoffMs;
          return {
            id: p.id,
            full_name: p.full_name,
            email: p.email,
            avatar_url: p.avatar_url,
            country: p.country,
            city: p.city,
            role: p.role,
            is_creator: isCreator,
            creator_display_name: creator?.display_name ?? null,
            creator_slug: creator?.slug ?? null,
            published_films_count: publishedByUser.get(p.id) ?? 0,
            total_films_count: totalFilmsByUser.get(p.id) ?? 0,
            storage_used_bytes: storageByUser.get(p.id) ?? 0,
            is_active: isActive,
            is_suspended: Boolean(p.is_suspended),
            suspended_at: p.suspended_at,
            suspended_reason: p.suspended_reason,
            created_at: p.created_at,
            last_active_at: p.last_active_at,
          };
        })
        .filter((u) => {
          if (filter === 'viewers' && u.is_creator) return false;
          if (filter === 'creators' && !u.is_creator) return false;
          if (filter === 'active' && !u.is_active) return false;
          if (filter === 'inactive' && u.is_active) return false;
          if (filter === 'suspended' && !u.is_suspended) return false;
          if (search) {
            const hay = `${u.full_name ?? ''} ${u.email ?? ''} ${u.creator_display_name ?? ''} ${u.city ?? ''}`.toLowerCase();
            if (!hay.includes(search)) return false;
          }
          return true;
        });

      return jsonResponse({ users: items, active_window_days: activeWindowDays });
    }

    // -------------------------------------------------------------------------
    // SUSPEND / REACTIVATE USER
    // -------------------------------------------------------------------------
    if (action === 'toggle_suspend') {
      const targetUserId = String(body.userId ?? '').trim();
      const suspend = Boolean(body.suspend);
      const reason = String(body.reason ?? '').trim() || null;

      if (!targetUserId) return jsonResponse({ error: 'userId is required.' }, 400);
      if (targetUserId === user.id) return jsonResponse({ error: 'You cannot suspend your own owner account.' }, 400);

      const { data: targetAdmin } = await admin.from('admin_roles').select('user_id').eq('user_id', targetUserId).maybeSingle();
      if (targetAdmin) return jsonResponse({ error: 'Cannot suspend another owner administrator.' }, 400);

      const { data: updated, error: updErr } = await admin
        .from('profiles')
        .update({
          is_suspended: suspend,
          suspended_at: suspend ? new Date().toISOString() : null,
          suspended_reason: suspend ? reason : null,
        })
        .eq('id', targetUserId)
        .select('id, email, full_name, is_suspended, suspended_reason')
        .single();

      if (updErr) return jsonResponse({ error: 'Failed to update account status.' }, 500);

      await admin.from('moderation_logs').insert({
        admin_user_id: user.id,
        action: suspend ? 'user_suspended' : 'user_reactivated',
        target_type: 'user',
        target_id: targetUserId,
        reason,
        metadata: { email: updated.email },
      });

      return jsonResponse({ ok: true, user: updated });
    }

    // -------------------------------------------------------------------------
    // FILMS MANAGEMENT
    // -------------------------------------------------------------------------
    if (action === 'films') {
      const filter = String(body.filter ?? 'all');
      const [filmsRes, reportsRes] = await Promise.all([
        admin
          .from('films')
          .select('*, creator:creator_profiles(id, display_name, slug, user_id), language:languages(name), genre:genres(name)')
          .order('created_at', { ascending: false }),
        admin.from('film_reports').select('film_id, status'),
      ]);

      const reportCounts = new Map<string, number>();
      const openReportCounts = new Map<string, number>();
      for (const r of reportsRes.data ?? []) {
        reportCounts.set(r.film_id, (reportCounts.get(r.film_id) ?? 0) + 1);
        if (r.status === 'open' || r.status === 'reviewing') {
          openReportCounts.set(r.film_id, (openReportCounts.get(r.film_id) ?? 0) + 1);
        }
      }

      const films = (filmsRes.data ?? [])
        .map((f) => ({
          ...f,
          reports_count: reportCounts.get(f.id) ?? 0,
          open_reports_count: openReportCounts.get(f.id) ?? 0,
        }))
        .filter((f) => {
          if (filter === 'published') return f.status === 'approved';
          if (filter === 'processing') return f.status === 'pending' || f.processing_status === 'processing' || f.processing_status === 'uploading';
          if (filter === 'reported') return f.reports_count > 0;
          if (filter === 'failed') return f.processing_status === 'failed';
          if (filter === 'removed') return f.status === 'removed';
          return true;
        });

      return jsonResponse({ films });
    }

    // -------------------------------------------------------------------------
    // REMOVE / UNPUBLISH FILM (preserves audit record; optional Mux asset delete)
    // -------------------------------------------------------------------------
    if (action === 'remove_film') {
      const filmId = String(body.filmId ?? '').trim();
      const reason = String(body.reason ?? '').trim() || 'Removed by platform moderation';
      const deleteMuxAsset = Boolean(body.deleteMuxAsset);

      if (!filmId) return jsonResponse({ error: 'filmId is required.' }, 400);

      const { data: film } = await admin.from('films').select('*').eq('id', filmId).maybeSingle();
      if (!film) return jsonResponse({ error: 'Film not found.' }, 404);

      let muxDeleted = false;
      if (deleteMuxAsset && film.video_provider === 'mux' && film.video_asset_id) {
        const muxId = Deno.env.get('MUX_TOKEN_ID')?.trim();
        const muxSecret = Deno.env.get('MUX_TOKEN_SECRET')?.trim();
        if (muxId && muxSecret) {
          const res = await fetch(`https://api.mux.com/video/v1/assets/${film.video_asset_id}`, {
            method: 'DELETE',
            headers: { Authorization: `Basic ${btoa(`${muxId}:${muxSecret}`)}` },
          }).catch(() => null);
          muxDeleted = Boolean(res && (res.ok || res.status === 404));
        }
      }

      const updates: Record<string, unknown> = {
        status: 'removed',
        is_featured_hero: false,
        removed_at: new Date().toISOString(),
        removed_reason: reason,
        removed_by: user.id,
      };
      if (muxDeleted) {
        updates.video_asset_id = null;
        updates.video_playback_id = null;
        updates.hls_playback_url = null;
        updates.quota_status = 'released';
        updates.reserved_bytes = 0;
      }

      const { error: updErr } = await admin.from('films').update(updates).eq('id', filmId);
      if (updErr) return jsonResponse({ error: 'Failed to remove film.' }, 500);

      await admin.from('moderation_logs').insert({
        admin_user_id: user.id,
        action: 'film_removed',
        target_type: 'film',
        target_id: filmId,
        reason,
        metadata: { title: film.title, deleteMuxAsset, muxDeleted },
      });

      await admin.from('notifications').insert({
        user_id: film.owner_user_id,
        audience: 'creator',
        type: 'film_removed',
        title: 'Film Removed by Moderation',
        message: `"${film.title}" was unpublished. Reason: ${reason}`,
        link_path: '/creator/films',
      });

      return jsonResponse({ ok: true, muxDeleted });
    }

    // -------------------------------------------------------------------------
    // RESTORE FILM (only if stream is intact & ready)
    // -------------------------------------------------------------------------
    if (action === 'restore_film') {
      const filmId = String(body.filmId ?? '').trim();
      const { data: film } = await admin.from('films').select('*').eq('id', filmId).maybeSingle();
      if (!film) return jsonResponse({ error: 'Film not found.' }, 404);
      if (film.processing_status !== 'ready' || !film.hls_playback_url || !film.video_asset_id) {
        return jsonResponse({ error: 'Cannot restore film because its video stream is no longer available.' }, 422);
      }

      await admin
        .from('films')
        .update({
          status: 'approved',
          removed_at: null,
          removed_reason: null,
          removed_by: null,
          published_at: film.published_at || new Date().toISOString(),
        })
        .eq('id', filmId);

      await admin.from('moderation_logs').insert({
        admin_user_id: user.id,
        action: 'film_restored',
        target_type: 'film',
        target_id: filmId,
        reason: String(body.reason ?? '').trim() || 'Restored after moderation review',
        metadata: { title: film.title },
      });

      return jsonResponse({ ok: true });
    }

    // -------------------------------------------------------------------------
    // REPORTS MANAGEMENT
    // -------------------------------------------------------------------------
    if (action === 'reports') {
      const { data: reports } = await admin
        .from('film_reports')
        .select('*, film:films(id, title, status, poster_url, hls_playback_url, processing_status, creator:creator_profiles(display_name)), reporter:profiles!film_reports_reporter_id_fkey(id, full_name, email)')
        .order('created_at', { ascending: false })
        .limit(200);

      return jsonResponse({ reports: reports ?? [] });
    }

    if (action === 'update_report') {
      const reportId = String(body.reportId ?? '').trim();
      const status = String(body.status ?? '');
      const moderationNote = String(body.moderationNote ?? '').trim() || null;

      if (!reportId || !['open', 'reviewing', 'resolved', 'dismissed'].includes(status)) {
        return jsonResponse({ error: 'Invalid reportId or status.' }, 400);
      }

      const { data: updated, error: updErr } = await admin
        .from('film_reports')
        .update({
          status,
          moderation_note: moderationNote,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', reportId)
        .select('id, film_id, status, moderation_note, reviewed_at')
        .single();

      if (updErr) return jsonResponse({ error: 'Failed to update report.' }, 500);

      await admin.from('moderation_logs').insert({
        admin_user_id: user.id,
        action: `report_${status}`,
        target_type: 'report',
        target_id: reportId,
        reason: moderationNote,
        metadata: { film_id: updated.film_id },
      });

      return jsonResponse({ ok: true, report: updated });
    }

    // -------------------------------------------------------------------------
    // PLATFORM ANALYTICS
    // -------------------------------------------------------------------------
    if (action === 'analytics') {
      const days = Number(body.days ?? 30);
      const isAllTime = days <= 0;
      const safeDays = isAllTime ? 60 : Math.max(7, Math.min(days, 180));
      const startDate = new Date(Date.now() - (safeDays - 1) * 24 * 60 * 60 * 1000);
      startDate.setUTCHours(0, 0, 0, 0);

      const [viewsRes, filmsRes, creatorsRes] = await Promise.all([
        admin.from('film_views').select('film_id, watched_seconds, is_completed, created_at').gte('created_at', isAllTime ? '2020-01-01' : startDate.toISOString()),
        admin.from('films').select('id, title, creator_id, status, views_count, unique_viewers_count, watch_time_seconds, completed_views_count, likes_count, comments_count, file_size_bytes, quota_status, video_asset_id').order('views_count', { ascending: false }),
        admin.from('creator_profiles').select('id, display_name, followers_count, films_count'),
      ]);

      const dailyMap = new Map<string, { day: string; views: number; watch_seconds: number; completed: number }>();
      for (let i = safeDays - 1; i >= 0; i--) {
        const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        dailyMap.set(d, { day: d, views: 0, watch_seconds: 0, completed: 0 });
      }
      for (const v of viewsRes.data ?? []) {
        const key = String(v.created_at).slice(0, 10);
        const bucket = dailyMap.get(key);
        if (bucket) {
          bucket.views += 1;
          bucket.watch_seconds += Number(v.watched_seconds ?? 0);
          if (v.is_completed) bucket.completed += 1;
        }
      }

      const creatorMap = new Map((creatorsRes.data ?? []).map((c) => [c.id, c.display_name]));
      const storageByCreator = new Map<string, { name: string; bytes: number; films: number; views: number }>();
      for (const f of filmsRes.data ?? []) {
        const cname = creatorMap.get(f.creator_id) ?? 'Unknown Creator';
        const cur = storageByCreator.get(f.creator_id) ?? { name: cname, bytes: 0, films: 0, views: 0 };
        cur.films += 1;
        cur.views += Number(f.views_count ?? 0);
        if (f.quota_status === 'committed' && f.video_asset_id) cur.bytes += Number(f.file_size_bytes ?? 0);
        storageByCreator.set(f.creator_id, cur);
      }

      return jsonResponse({
        daily: Array.from(dailyMap.values()),
        top_films: (filmsRes.data ?? []).slice(0, 10).map((f) => ({
          ...f,
          creator_name: creatorMap.get(f.creator_id) ?? 'Unknown',
        })),
        top_creators: Array.from(storageByCreator.values()).sort((a, b) => b.views - a.views).slice(0, 10),
      });
    }

    // -------------------------------------------------------------------------
    // PLATFORM SETTINGS
    // -------------------------------------------------------------------------
    if (action === 'settings') {
      const [sRes, plansRes] = await Promise.all([
        admin.from('platform_settings').select('*').eq('id', 1).single(),
        admin.from('subscription_plans').select('*').order('sort_order', { ascending: true }),
      ]);
      return jsonResponse({ settings: sRes.data, plans: plansRes.data ?? [] });
    }

    if (action === 'update_settings') {
      const input = (body.settings as Record<string, unknown> | undefined) ?? {};
      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
        updated_by: user.id,
      };
      if (typeof input.subscriptions_enabled === 'boolean') patch.subscriptions_enabled = input.subscriptions_enabled;
      if (typeof input.auto_approve_films === 'boolean') patch.auto_approve_films = input.auto_approve_films;
      if (typeof input.viewer_platform_enabled === 'boolean') patch.viewer_platform_enabled = input.viewer_platform_enabled;
      if (typeof input.creator_platform_enabled === 'boolean') patch.creator_platform_enabled = input.creator_platform_enabled;
      if (typeof input.maintenance_message === 'string' || input.maintenance_message === null) {
        patch.maintenance_message = input.maintenance_message ? String(input.maintenance_message).slice(0, 500) : null;
      }
      if (Number.isFinite(Number(input.max_video_duration_seconds))) {
        patch.max_video_duration_seconds = Math.max(60, Math.min(10800, Math.round(Number(input.max_video_duration_seconds))));
      }
      if (Number.isFinite(Number(input.max_creator_storage_bytes))) {
        patch.max_creator_storage_bytes = Math.max(10 * 1024 * 1024, Math.round(Number(input.max_creator_storage_bytes)));
      }
      if (Number.isFinite(Number(input.active_user_window_days))) {
        patch.active_user_window_days = Math.max(1, Math.min(90, Math.round(Number(input.active_user_window_days))));
      }

      const { data: updated, error: updErr } = await admin
        .from('platform_settings')
        .update(patch)
        .eq('id', 1)
        .select('*')
        .single();

      if (updErr) return jsonResponse({ error: 'Failed to save platform settings.' }, 500);

      await admin.from('moderation_logs').insert({
        admin_user_id: user.id,
        action: 'settings_updated',
        target_type: 'settings',
        target_id: '1',
        reason: 'Updated platform configuration',
        metadata: patch,
      });

      return jsonResponse({ ok: true, settings: updated });
    }

    return jsonResponse({ error: `Unknown admin action: ${action}` }, 400);
  } catch (err) {
    console.error('admin-api error:', err);
    return jsonResponse({ error: 'Internal server error handling admin request.' }, 500);
  }
});
