-- ============================================================================
-- CINEVERSE MIGRATION 0008
-- Complete Platform Upgrade:
--  1. Fix stats trigger bug (app.internal_stats_update bypass inside trusted RPC/triggers)
--     + backfill real stats on existing films
--  2. Strict creator quota: 20 min max per video, 200 MB total storage per creator,
--     unlimited video count, atomic advisory-locked storage reservation
--  3. Auto-approve support + 'removed' moderation status on films
--  4. Private Owner Admin system: admin_roles, platform_settings, moderation_logs,
--     user_activity, enhanced film_reports, user suspension flags
--  5. Updated analytics RPC (supports 7/30/90/All Time + completed views + reviews)
-- ============================================================================

-- 1. SCHEMA ENHANCEMENTS
-- ----------------------------------------------------------------------------

-- Profiles: activity tracking & suspension flags (protected from self-tampering)
alter table public.profiles
  add column if not exists last_active_at timestamptz not null default now(),
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_reason text;

create index if not exists idx_profiles_last_active_at on public.profiles (last_active_at desc);
create index if not exists idx_profiles_is_suspended on public.profiles (is_suspended) where is_suspended = true;

-- Films: completed views counter, quota reservation tracking, moderation removal, auto-approval
alter table public.films
  add column if not exists completed_views_count bigint not null default 0 check (completed_views_count >= 0),
  add column if not exists reserved_bytes bigint not null default 0 check (reserved_bytes >= 0),
  add column if not exists quota_status text not null default 'none',
  add column if not exists reservation_expires_at timestamptz,
  add column if not exists auto_approved boolean not null default false,
  add column if not exists removed_at timestamptz,
  add column if not exists removed_reason text,
  add column if not exists removed_by uuid references auth.users(id) on delete set null;

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.films'::regclass and conname = 'films_status_check'
  ) then
    alter table public.films drop constraint films_status_check;
  end if;
  alter table public.films
    add constraint films_status_check
    check (status = any (array['draft'::text, 'pending'::text, 'approved'::text, 'rejected'::text, 'removed'::text]));

  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.films'::regclass and conname = 'films_quota_status_check'
  ) then
    alter table public.films drop constraint films_quota_status_check;
  end if;
  alter table public.films
    add constraint films_quota_status_check
    check (quota_status = any (array['none'::text, 'reserved'::text, 'committed'::text, 'released'::text]));
end $$;

-- Mark existing ready uploaded films with file_size_bytes as committed so storage accounting is exact
update public.films
set quota_status = 'committed'
where video_asset_id is not null
  and file_size_bytes is not null
  and file_size_bytes > 0
  and processing_status <> 'failed'
  and quota_status = 'none';

create index if not exists idx_films_creator_quota
  on public.films (creator_id, quota_status, processing_status);
create index if not exists idx_films_reservation_expiry
  on public.films (reservation_expires_at)
  where quota_status = 'reserved';
create index if not exists idx_films_status_created
  on public.films (status, created_at desc);

-- film_views: track completion state & last heartbeat cleanly
alter table public.film_views
  add column if not exists is_completed boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_film_views_film_created
  on public.film_views (film_id, created_at desc);

-- film_reports: moderation workflow fields
alter table public.film_reports
  add column if not exists moderation_note text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

create index if not exists idx_film_reports_status_created
  on public.film_reports (status, created_at desc);

-- Update default Free subscription plan limits to reflect 20 min / 200 MB / unlimited count display
update public.subscription_plans
set max_duration_seconds = 1200,
    max_file_size_bytes = 209715200
where code = 'free';

-- 2. NEW SECURITY & PLATFORM TABLES (RLS ENABLED ON EVERY TABLE)
-- ----------------------------------------------------------------------------

-- Server-verified Owner Admin allowlist (NO public registration, NO self-escalation)
create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  label text not null default 'owner',
  granted_by uuid references auth.users(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

alter table public.admin_roles enable row level security;

revoke all on public.admin_roles from public, anon, authenticated;
grant select on public.admin_roles to authenticated;

drop policy if exists "admin_roles_select_own" on public.admin_roles;
create policy "admin_roles_select_own" on public.admin_roles
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Helper function: checks ONLY server-side admin_roles allowlist (never user_metadata)
create or replace function private.is_owner_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_roles where user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_owner_admin() from public;
grant execute on function private.is_owner_admin() to authenticated, service_role;

-- Public boolean check for protected /owner-control routes
create or replace function public.is_current_user_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null then false
    else exists (select 1 from public.admin_roles where user_id = (select auth.uid()))
  end;
$$;

revoke all on function public.is_current_user_admin() from public, anon;
grant execute on function public.is_current_user_admin() to authenticated, service_role;

-- Single-row platform settings table
create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  subscriptions_enabled boolean not null default false,
  auto_approve_films boolean not null default true,
  max_video_duration_seconds integer not null default 1200 check (max_video_duration_seconds between 60 and 10800),
  max_creator_storage_bytes bigint not null default 209715200 check (max_creator_storage_bytes >= 10485760),
  active_user_window_days integer not null default 7 check (active_user_window_days between 1 and 90),
  viewer_platform_enabled boolean not null default true,
  creator_platform_enabled boolean not null default true,
  maintenance_message text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.platform_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.platform_settings enable row level security;

revoke all on public.platform_settings from public, anon, authenticated;
grant select on public.platform_settings to anon, authenticated;
grant update on public.platform_settings to authenticated;

drop policy if exists "platform_settings_read_all" on public.platform_settings;
create policy "platform_settings_read_all" on public.platform_settings
  for select to anon, authenticated
  using (true);

drop policy if exists "platform_settings_admin_update" on public.platform_settings;
create policy "platform_settings_admin_update" on public.platform_settings
  for update to authenticated
  using (private.is_owner_admin())
  with check (private.is_owner_admin());

-- Immutable admin moderation audit log
create table if not exists public.moderation_logs (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_type text not null check (target_type in ('film', 'user', 'report', 'settings')),
  target_id text,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_moderation_logs_created on public.moderation_logs (created_at desc);
create index if not exists idx_moderation_logs_target on public.moderation_logs (target_type, target_id);

alter table public.moderation_logs enable row level security;

revoke all on public.moderation_logs from public, anon, authenticated;
grant select, insert on public.moderation_logs to authenticated;

drop policy if exists "moderation_logs_admin_select" on public.moderation_logs;
create policy "moderation_logs_admin_select" on public.moderation_logs
  for select to authenticated
  using (private.is_owner_admin());

drop policy if exists "moderation_logs_admin_insert" on public.moderation_logs;
create policy "moderation_logs_admin_insert" on public.moderation_logs
  for insert to authenticated
  with check (private.is_owner_admin() and admin_user_id = (select auth.uid()));

-- Lightweight authenticated user activity table
create table if not exists public.user_activity (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in ('heartbeat', 'login', 'watch', 'upload', 'like', 'comment', 'review')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_activity_user_created on public.user_activity (user_id, created_at desc);
create index if not exists idx_user_activity_created on public.user_activity (created_at desc);

alter table public.user_activity enable row level security;

revoke all on public.user_activity from public, anon, authenticated;
grant select on public.user_activity to authenticated;

drop policy if exists "user_activity_select_own_or_admin" on public.user_activity;
create policy "user_activity_select_own_or_admin" on public.user_activity
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_owner_admin());

-- Allow owner admins to view & moderate film_reports
drop policy if exists "film_reports_admin_select" on public.film_reports;
create policy "film_reports_admin_select" on public.film_reports
  for select to authenticated
  using (private.is_owner_admin());

drop policy if exists "film_reports_admin_update" on public.film_reports;
create policy "film_reports_admin_update" on public.film_reports
  for update to authenticated
  using (private.is_owner_admin())
  with check (private.is_owner_admin());

-- Guard profiles against self-tampering of role or suspension flags
create or replace function private.guard_profile_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_end_user_request()
     and current_setting('app.internal_profile_update', true) is distinct from 'on'
     and not private.is_owner_admin() then
    new.role := old.role;
    new.is_suspended := old.is_suspended;
    new.suspended_at := old.suspended_at;
    new.suspended_reason := old.suspended_reason;
    new.last_active_at := old.last_active_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_privileged_fields on public.profiles;
create trigger trg_guard_profile_privileged_fields
  before update on public.profiles
  for each row execute function private.guard_profile_privileged_fields();

-- Throttled authenticated heartbeat RPC (updates last_active_at at most every 5 min)
create or replace function public.record_user_heartbeat(p_event_type text default 'heartbeat')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_last timestamptz;
  v_safe_event text := case
    when p_event_type in ('heartbeat', 'login', 'watch', 'upload', 'like', 'comment', 'review') then p_event_type
    else 'heartbeat'
  end;
begin
  if v_uid is null then return; end if;

  select last_active_at into v_last from public.profiles where id = v_uid;
  if v_last is not null and v_last > now() - interval '5 minutes' and v_safe_event = 'heartbeat' then
    return;
  end if;

  perform set_config('app.internal_profile_update', 'on', true);
  update public.profiles set last_active_at = now() where id = v_uid;
  perform set_config('app.internal_profile_update', 'off', true);

  insert into public.user_activity (user_id, event_type)
  values (v_uid, v_safe_event);
end;
$$;

revoke all on function public.record_user_heartbeat(text) from public, anon;
grant execute on function public.record_user_heartbeat(text) to authenticated;

-- 3. FIX ANALYTICS & ENGAGEMENT TRIGGERS (ROOT CAUSE FIX!)
-- ----------------------------------------------------------------------------

-- Update guard_and_enforce_film so trusted SECURITY DEFINER stat functions
-- (setting app.internal_stats_update = 'on') can update aggregate metrics,
-- while direct end-user UPDATEs CANNOT tamper with any stats, video fields, or status.
create or replace function private.guard_and_enforce_film()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_creator_user uuid;
  v_is_client boolean := private.is_end_user_request();
  v_is_internal_stats boolean := (current_setting('app.internal_stats_update', true) = 'on');
  v_max_duration integer := 1200;
  v_max_storage bigint := 209715200;
  v_auto_approve boolean := true;
  v_is_suspended boolean := false;
begin
  select user_id into v_creator_user from public.creator_profiles where id = new.creator_id;
  if v_creator_user is null then
    raise exception 'Invalid creator profile.';
  end if;

  select max_video_duration_seconds, max_creator_storage_bytes, auto_approve_films
    into v_max_duration, v_max_storage, v_auto_approve
  from public.platform_settings where id = 1;

  v_max_duration := coalesce(v_max_duration, 1200);
  v_max_storage := coalesce(v_max_storage, 209715200);
  v_auto_approve := coalesce(v_auto_approve, true);

  if tg_op = 'INSERT' then
    new.owner_user_id := v_creator_user;
  end if;

  if v_is_client then
    -- Allow trusted internal stats/counter updates ONLY (leaves all security columns untouched)
    if tg_op = 'UPDATE' and v_is_internal_stats then
      new.owner_user_id := old.owner_user_id;
      new.creator_id := old.creator_id;
      new.video_provider := old.video_provider;
      new.video_upload_id := old.video_upload_id;
      new.video_asset_id := old.video_asset_id;
      new.video_playback_id := old.video_playback_id;
      new.hls_playback_url := old.hls_playback_url;
      new.processing_status := old.processing_status;
      new.processing_error := old.processing_error;
      new.video_uploaded_at := old.video_uploaded_at;
      new.video_processing_progress := old.video_processing_progress;
      new.status := old.status;
      new.is_featured_hero := old.is_featured_hero;
      new.is_award_winning := old.is_award_winning;
      new.rejection_reason := old.rejection_reason;
      new.published_at := old.published_at;
      new.reserved_bytes := old.reserved_bytes;
      new.quota_status := old.quota_status;
      new.reservation_expires_at := old.reservation_expires_at;
      new.removed_at := old.removed_at;
      new.removed_reason := old.removed_reason;
      new.removed_by := old.removed_by;
      new.auto_approved := old.auto_approved;
      return new;
    end if;

    if tg_op = 'INSERT' then
      select coalesce(is_suspended, false) into v_is_suspended from public.profiles where id = (select auth.uid());
      if v_is_suspended then
        raise exception 'Your account is currently suspended and cannot create new films.';
      end if;
      if new.owner_user_id <> (select auth.uid()) then
        raise exception 'You can only upload films to your own creator profile.';
      end if;
      if new.status not in ('draft', 'pending') then
        raise exception 'New films must start as draft before upload and publishing.';
      end if;
      new.video_upload_id := null;
      new.video_asset_id := null;
      new.video_playback_id := null;
      new.hls_playback_url := null;
      new.processing_status := 'awaiting_upload';
      new.processing_error := null;
      new.video_uploaded_at := null;
      new.video_processing_progress := 0;
      new.reserved_bytes := 0;
      new.quota_status := 'none';
      new.reservation_expires_at := null;
      new.auto_approved := false;
      new.removed_at := null;
      new.removed_reason := null;
      new.removed_by := null;
      if new.status = 'pending' then
        raise exception 'Upload and process your film video before publishing.';
      end if;
      new.is_featured_hero := false;
      new.is_award_winning := false;
      new.rejection_reason := null;
      new.published_at := null;
      new.views_count := 0;
      new.unique_viewers_count := 0;
      new.watch_time_seconds := 0;
      new.completed_views_count := 0;
      new.likes_count := 0;
      new.comments_count := 0;
      new.avg_rating := 0;
      new.ratings_count := 0;
      new.completion_rate := 0;
    else
      -- Lock server-owned video, quota, moderation, and analytics columns
      new.video_provider := old.video_provider;
      new.video_upload_id := old.video_upload_id;
      new.video_asset_id := old.video_asset_id;
      new.video_playback_id := old.video_playback_id;
      new.hls_playback_url := old.hls_playback_url;
      new.processing_status := old.processing_status;
      new.processing_error := old.processing_error;
      new.video_uploaded_at := old.video_uploaded_at;
      new.video_processing_progress := old.video_processing_progress;
      new.reserved_bytes := old.reserved_bytes;
      new.quota_status := old.quota_status;
      new.reservation_expires_at := old.reservation_expires_at;
      new.auto_approved := old.auto_approved;
      new.removed_at := old.removed_at;
      new.removed_reason := old.removed_reason;
      new.removed_by := old.removed_by;

      if new.status is distinct from old.status then
        if old.status = 'removed' then
          raise exception 'This film was removed by moderation and cannot be republished by the creator.';
        end if;
        if not (old.status in ('draft', 'rejected') and new.status = 'pending')
           and not (old.status = 'pending' and new.status = 'draft') then
          raise exception 'Use the Publish action once your video finishes processing.';
        end if;
        if new.status = 'pending' then
          if not new.copyright_confirmed then
            raise exception 'Copyright ownership confirmation is required before publishing.';
          end if;
          if new.video_asset_id is null or char_length(trim(new.video_asset_id)) = 0 then
            raise exception 'A verified uploaded video asset is required before publishing.';
          end if;
          if new.processing_status <> 'ready' then
            raise exception 'Video processing is still "%". Wait until it finishes before publishing.', new.processing_status;
          end if;
          if new.hls_playback_url is null or char_length(trim(new.hls_playback_url)) = 0 then
            raise exception 'Verified playback URL is missing. Check video processing status first.';
          end if;
          if new.duration_seconds > v_max_duration then
            raise exception 'Video exceeds the % minute maximum duration limit.', round(v_max_duration / 60.0);
          end if;
        end if;
      end if;

      new.owner_user_id := old.owner_user_id;
      new.creator_id := old.creator_id;
      new.is_featured_hero := old.is_featured_hero;
      new.is_award_winning := old.is_award_winning;
      new.rejection_reason := old.rejection_reason;
      new.published_at := old.published_at;
      new.views_count := old.views_count;
      new.unique_viewers_count := old.unique_viewers_count;
      new.watch_time_seconds := old.watch_time_seconds;
      new.completed_views_count := old.completed_views_count;
      new.likes_count := old.likes_count;
      new.comments_count := old.comments_count;
      new.avg_rating := old.avg_rating;
      new.ratings_count := old.ratings_count;
      new.completion_rate := old.completion_rate;
    end if;
  else
    -- Service role / admin / trusted backend path: still enforce real ready stream before approval!
    if new.status = 'approved' and (
      new.hls_playback_url is null
      or char_length(trim(new.hls_playback_url)) = 0
      or new.processing_status <> 'ready'
      or new.video_asset_id is null
      or char_length(trim(new.video_asset_id)) = 0
    ) then
      raise exception 'Cannot approve film "%" until processing_status is "ready" with a real asset ID and playback URL.', new.title;
    end if;
  end if;

  if new.copyright_confirmed and new.copyright_confirmed_at is null then
    new.copyright_confirmed_at := now();
  end if;
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') and new.published_at is null then
    new.published_at := now();
  end if;

  return new;
end;
$$;

-- Update engagement & stats sync triggers to set app.internal_stats_update = 'on'
create or replace function private.sync_likes_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_film_id uuid := coalesce(new.film_id, old.film_id);
begin
  perform set_config('app.internal_stats_update', 'on', true);
  update public.films
  set likes_count = (select count(*)::bigint from public.likes where film_id = v_film_id)
  where id = v_film_id;
  perform set_config('app.internal_stats_update', 'off', true);
  return coalesce(new, old);
end;
$$;

create or replace function private.sync_comments_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_film_id uuid := coalesce(new.film_id, old.film_id);
begin
  perform set_config('app.internal_stats_update', 'on', true);
  update public.films
  set comments_count = (select count(*)::bigint from public.comments where film_id = v_film_id)
  where id = v_film_id;
  perform set_config('app.internal_stats_update', 'off', true);
  return coalesce(new, old);
end;
$$;

create or replace function private.sync_reviews_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_film_id uuid := coalesce(new.film_id, old.film_id);
begin
  perform set_config('app.internal_stats_update', 'on', true);
  update public.films
  set avg_rating = coalesce((select round(avg(rating)::numeric, 2) from public.reviews where film_id = v_film_id), 0),
      ratings_count = (select count(*)::integer from public.reviews where film_id = v_film_id)
  where id = v_film_id;
  perform set_config('app.internal_stats_update', 'off', true);
  return coalesce(new, old);
end;
$$;

-- Fixed record_film_view: counts meaningful views (>=3s), deduplicates 30m window per session,
-- tracks completed views (>=90%), updates aggregate film stats safely with internal flag!
create or replace function public.record_film_view(
  p_film_id uuid,
  p_session_key text,
  p_watched_seconds integer default 0,
  p_completion_percent numeric default 0,
  p_device_type text default 'web'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_film public.films%rowtype;
  v_recent_id bigint;
  v_safe_watched integer := greatest(0, least(coalesce(p_watched_seconds, 0), 21600));
  v_safe_completion numeric(5,2) := greatest(0, least(coalesce(p_completion_percent, 0), 100));
  v_is_completed boolean := (v_safe_completion >= 90);
begin
  select * into v_film from public.films where id = p_film_id and status = 'approved';
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'film_not_found');
  end if;
  if char_length(trim(coalesce(p_session_key, ''))) < 6 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_session_key');
  end if;
  if v_safe_watched < 3 then
    return jsonb_build_object('ok', false, 'reason', 'below_view_threshold');
  end if;

  -- Clamp watched seconds to film duration + small tolerance (never trust spoofed 6h watch on 90s film)
  if v_film.duration_seconds > 0 then
    v_safe_watched := least(v_safe_watched, v_film.duration_seconds);
    v_safe_completion := least(100, round((v_safe_watched::numeric / v_film.duration_seconds::numeric) * 100, 2));
    v_is_completed := (v_safe_completion >= 90);
  end if;

  select id into v_recent_id
  from public.film_views
  where film_id = p_film_id
    and session_key = p_session_key
    and created_at > now() - interval '30 minutes'
  order by created_at desc
  limit 1;

  if v_recent_id is not null then
    update public.film_views
    set watched_seconds = greatest(watched_seconds, v_safe_watched),
        completion_percent = greatest(completion_percent, v_safe_completion),
        is_completed = is_completed or v_is_completed,
        viewer_id = coalesce(viewer_id, v_uid),
        updated_at = now()
    where id = v_recent_id;
  else
    insert into public.film_views (
      film_id, viewer_id, session_key, watched_seconds, completion_percent, is_completed, device_type, updated_at
    )
    values (
      p_film_id, v_uid, p_session_key, v_safe_watched, v_safe_completion, v_is_completed,
      coalesce(nullif(p_device_type, ''), 'web'), now()
    );
  end if;

  -- Recompute exact aggregate metrics from source tables (tamper-proof & drift-free!)
  perform set_config('app.internal_stats_update', 'on', true);
  update public.films f
  set views_count = (select count(*)::bigint from public.film_views where film_id = p_film_id),
      unique_viewers_count = (select count(distinct coalesce(viewer_id::text, session_key))::bigint from public.film_views where film_id = p_film_id),
      watch_time_seconds = coalesce((select sum(watched_seconds)::bigint from public.film_views where film_id = p_film_id), 0),
      completed_views_count = (select count(*)::bigint from public.film_views where film_id = p_film_id and is_completed = true),
      completion_rate = coalesce((select round(avg(completion_percent)::numeric, 2) from public.film_views where film_id = p_film_id), 0)
  where f.id = p_film_id;
  perform set_config('app.internal_stats_update', 'off', true);

  if v_uid is not null and v_recent_id is null then
    perform set_config('app.internal_profile_update', 'on', true);
    update public.profiles set last_active_at = now() where id = v_uid;
    perform set_config('app.internal_profile_update', 'off', true);
    insert into public.user_activity (user_id, event_type, metadata)
    values (v_uid, 'watch', jsonb_build_object('film_id', p_film_id));
  end if;

  return jsonb_build_object('ok', true, 'deduplicated', (v_recent_id is not null));
end;
$$;

-- 4. STRICT CREATOR 200 MB STORAGE & 20-MINUTE DURATION QUOTA (ATOMIC)
-- ----------------------------------------------------------------------------

-- Compute real video-only storage for a creator (excludes thumbnails/posters, excludes expired reservations & failed videos)
create or replace function private.get_creator_storage_breakdown(
  p_creator_id uuid,
  p_exclude_film_id uuid default null
)
returns table (committed_bytes bigint, reserved_bytes bigint, total_bytes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(sum(
      case
        when f.quota_status = 'committed' and f.processing_status <> 'failed' and f.video_asset_id is not null
          then coalesce(f.file_size_bytes, 0)
        else 0
      end
    ), 0)::bigint as committed_bytes,
    coalesce(sum(
      case
        when f.quota_status = 'reserved' and f.reservation_expires_at > now() and f.processing_status <> 'failed'
          then greatest(f.reserved_bytes, 0)
        else 0
      end
    ), 0)::bigint as reserved_bytes,
    coalesce(sum(
      case
        when f.quota_status = 'committed' and f.processing_status <> 'failed' and f.video_asset_id is not null
          then coalesce(f.file_size_bytes, 0)
        when f.quota_status = 'reserved' and f.reservation_expires_at > now() and f.processing_status <> 'failed'
          then greatest(f.reserved_bytes, 0)
        else 0
      end
    ), 0)::bigint as total_bytes
  from public.films f
  where f.creator_id = p_creator_id
    and (p_exclude_film_id is null or f.id <> p_exclude_film_id);
$$;

-- Atomic reservation called by create-video-upload (service_role ONLY)
create or replace function public.reserve_creator_video_quota(
  p_creator_id uuid,
  p_film_id uuid,
  p_file_size_bytes bigint,
  p_duration_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max_storage bigint := 209715200;
  v_max_duration integer := 1200;
  v_committed bigint := 0;
  v_reserved bigint := 0;
  v_total bigint := 0;
begin
  -- Serialize concurrent uploads for this creator
  perform pg_advisory_xact_lock(hashtext('cineverse_quota_' || p_creator_id::text));

  select max_creator_storage_bytes, max_video_duration_seconds
    into v_max_storage, v_max_duration
  from public.platform_settings where id = 1;

  v_max_storage := coalesce(v_max_storage, 209715200);
  v_max_duration := coalesce(v_max_duration, 1200);

  if p_duration_seconds <= 0 or p_duration_seconds > v_max_duration then
    return jsonb_build_object(
      'ok', false,
      'code', 'DURATION_LIMIT_EXCEEDED',
      'error', format('Video duration exceeds the %s-minute maximum limit per video.', round(v_max_duration / 60.0)),
      'max_duration_seconds', v_max_duration
    );
  end if;

  if p_file_size_bytes <= 0 then
    return jsonb_build_object(
      'ok', false,
      'code', 'INVALID_FILE_SIZE',
      'error', 'Invalid video file size.'
    );
  end if;

  -- Release stale expired reservations for this creator automatically
  update public.films
  set quota_status = 'released',
      reserved_bytes = 0,
      reservation_expires_at = null,
      processing_status = case when processing_status = 'uploading' then 'awaiting_upload' else processing_status end
  where creator_id = p_creator_id
    and quota_status = 'reserved'
    and reservation_expires_at <= now();

  select committed_bytes, reserved_bytes, total_bytes
    into v_committed, v_reserved, v_total
  from private.get_creator_storage_breakdown(p_creator_id, p_film_id);

  if v_total + p_file_size_bytes > v_max_storage then
    return jsonb_build_object(
      'ok', false,
      'code', 'STORAGE_LIMIT_EXCEEDED',
      'error', 'Your 200 MB storage limit is full. Delete an existing video to upload a new one.',
      'storage_used_bytes', v_committed,
      'storage_reserved_bytes', v_reserved,
      'storage_remaining_bytes', greatest(0, v_max_storage - v_total),
      'storage_limit_bytes', v_max_storage
    );
  end if;

  update public.films
  set quota_status = 'reserved',
      reserved_bytes = p_file_size_bytes,
      file_size_bytes = p_file_size_bytes,
      duration_seconds = p_duration_seconds,
      reservation_expires_at = now() + interval '2 hours'
  where id = p_film_id and creator_id = p_creator_id;

  return jsonb_build_object(
    'ok', true,
    'storage_used_bytes', v_committed,
    'storage_reserved_bytes', v_reserved + p_file_size_bytes,
    'storage_remaining_bytes', greatest(0, v_max_storage - (v_total + p_file_size_bytes)),
    'storage_limit_bytes', v_max_storage,
    'max_duration_seconds', v_max_duration
  );
end;
$$;

revoke all on function public.reserve_creator_video_quota(uuid, uuid, bigint, integer) from public, anon, authenticated;
grant execute on function public.reserve_creator_video_quota(uuid, uuid, bigint, integer) to service_role;

-- Updated get_creator_quota_summary returns real 200 MB storage & 20-min limits alongside plan details
create or replace function public.get_creator_quota_summary()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_creator public.creator_profiles%rowtype;
  v_plan public.subscription_plans%rowtype;
  v_sub public.subscriptions%rowtype;
  v_quota public.upload_quotas%rowtype;
  v_period date := date_trunc('month', now())::date;
  v_max_storage bigint := 209715200;
  v_max_duration integer := 1200;
  v_committed bigint := 0;
  v_reserved bigint := 0;
  v_total bigint := 0;
  v_settings public.platform_settings%rowtype;
begin
  if v_uid is null then raise exception 'Authentication required.'; end if;
  select * into v_creator from public.creator_profiles where user_id = v_uid;
  if not found then return null; end if;

  select * into v_settings from public.platform_settings where id = 1;
  v_max_storage := coalesce(v_settings.max_creator_storage_bytes, 209715200);
  v_max_duration := coalesce(v_settings.max_video_duration_seconds, 1200);

  select * into v_sub from public.subscriptions
  where creator_id = v_creator.id and status in ('active', 'trialing')
  order by created_at desc limit 1;

  if found then
    select * into v_plan from public.subscription_plans where id = v_sub.plan_id;
  else
    select * into v_plan from public.subscription_plans where code = 'free' limit 1;
  end if;

  select committed_bytes, reserved_bytes, total_bytes
    into v_committed, v_reserved, v_total
  from private.get_creator_storage_breakdown(v_creator.id, null);

  insert into public.upload_quotas (user_id, creator_id, period_month, uploads_used, uploads_limit, bytes_used)
  values (v_uid, v_creator.id, v_period, 0, coalesce(v_plan.max_uploads_per_month, 999999), v_committed)
  on conflict (creator_id, period_month) do update
    set bytes_used = v_committed
  returning * into v_quota;

  return jsonb_build_object(
    'creator_id', v_creator.id,
    'plan', to_jsonb(v_plan),
    'subscription', case when v_sub.id is not null then to_jsonb(v_sub) else null end,
    'storage', jsonb_build_object(
      'used_bytes', v_committed,
      'reserved_bytes', v_reserved,
      'total_bytes', v_total,
      'limit_bytes', v_max_storage,
      'remaining_bytes', greatest(0, v_max_storage - v_total),
      'max_duration_seconds', v_max_duration,
      'unlimited_videos', true
    ),
    'quota', jsonb_build_object(
      'period_month', v_quota.period_month,
      'uploads_used', v_quota.uploads_used,
      'uploads_limit', v_quota.uploads_limit,
      'uploads_remaining', 999999,
      'bytes_used', v_committed
    )
  );
end;
$$;

-- 5. UPGRADED CREATOR ANALYTICS RPC (supports 7, 30, 90, and 0 = ALL TIME)
-- ----------------------------------------------------------------------------
create or replace function public.get_creator_analytics(p_days integer default 30)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_creator_id uuid;
  v_is_all_time boolean := (coalesce(p_days, 30) <= 0);
  v_days integer := case when coalesce(p_days, 30) <= 0 then 30 else greatest(7, least(p_days, 365)) end;
  v_start_date date;
  v_daily jsonb;
  v_totals jsonb;
  v_by_film jsonb;
begin
  if v_uid is null then raise exception 'Authentication required.'; end if;
  select id into v_creator_id from public.creator_profiles where user_id = v_uid;
  if v_creator_id is null then raise exception 'Creator profile not found.'; end if;

  if v_is_all_time then
    select coalesce(min(fv.created_at::date), current_date - 29)
      into v_start_date
    from public.film_views fv
    join public.films f on f.id = fv.film_id
    where f.creator_id = v_creator_id;
    -- Cap visual chart range to 180 days max for readable axis while totals stay true all-time
    v_start_date := greatest(v_start_date, current_date - 179);
  else
    v_start_date := current_date - (v_days - 1);
  end if;

  select jsonb_build_object(
    'total_views', case when v_is_all_time
      then coalesce((select sum(f2.views_count)::bigint from public.films f2 where f2.creator_id = v_creator_id), 0)
      else (select count(*)::bigint from public.film_views fv join public.films fm on fm.id = fv.film_id where fm.creator_id = v_creator_id and fv.created_at >= v_start_date::timestamptz)
    end,
    'unique_viewers', (
      select count(distinct coalesce(fv.viewer_id::text, fv.session_key))::bigint
      from public.film_views fv
      join public.films fm on fm.id = fv.film_id
      where fm.creator_id = v_creator_id
        and (v_is_all_time or fv.created_at >= v_start_date::timestamptz)
    ),
    'total_watch_time_seconds', case when v_is_all_time
      then coalesce((select sum(f2.watch_time_seconds)::bigint from public.films f2 where f2.creator_id = v_creator_id), 0)
      else coalesce((select sum(fv.watched_seconds)::bigint from public.film_views fv join public.films fm on fm.id = fv.film_id where fm.creator_id = v_creator_id and fv.created_at >= v_start_date::timestamptz), 0)
    end,
    'completed_views', case when v_is_all_time
      then coalesce((select sum(f2.completed_views_count)::bigint from public.films f2 where f2.creator_id = v_creator_id), 0)
      else (select count(*)::bigint from public.film_views fv join public.films fm on fm.id = fv.film_id where fm.creator_id = v_creator_id and fv.is_completed and fv.created_at >= v_start_date::timestamptz)
    end,
    'avg_watch_duration_seconds', (
      select case when count(*) > 0 then round(avg(fv.watched_seconds)::numeric, 0) else 0 end
      from public.film_views fv
      join public.films fm on fm.id = fv.film_id
      where fm.creator_id = v_creator_id
        and (v_is_all_time or fv.created_at >= v_start_date::timestamptz)
    ),
    'total_likes', (
      select count(*)::bigint
      from public.likes l
      join public.films fm on fm.id = l.film_id
      where fm.creator_id = v_creator_id
        and (v_is_all_time or l.created_at >= v_start_date::timestamptz)
    ),
    'total_comments', (
      select count(*)::bigint
      from public.comments c
      join public.films fm on fm.id = c.film_id
      where fm.creator_id = v_creator_id
        and (v_is_all_time or c.created_at >= v_start_date::timestamptz)
    ),
    'total_reviews', (
      select count(*)::bigint
      from public.reviews r
      join public.films fm on fm.id = r.film_id
      where fm.creator_id = v_creator_id
        and (v_is_all_time or r.created_at >= v_start_date::timestamptz)
    ),
    'avg_completion_rate', coalesce((
      select round(avg(fv.completion_percent)::numeric, 1)
      from public.film_views fv
      join public.films fm on fm.id = fv.film_id
      where fm.creator_id = v_creator_id
        and (v_is_all_time or fv.created_at >= v_start_date::timestamptz)
    ), 0),
    'total_films', count(*),
    'published_films', count(*) filter (where f.status = 'approved'),
    'pending_films', count(*) filter (where f.status = 'pending' or f.processing_status in ('uploading', 'processing')),
    'rejected_films', count(*) filter (where f.status = 'rejected'),
    'removed_films', count(*) filter (where f.status = 'removed')
  ) into v_totals
  from public.films f
  where f.creator_id = v_creator_id;

  select coalesce(jsonb_agg(row_to_json(d) order by d.day), '[]'::jsonb)
  into v_daily
  from (
    select
      gs.day::date as day,
      coalesce(count(fv.id), 0) as views,
      coalesce(sum(fv.watched_seconds), 0) as watch_seconds,
      coalesce(count(fv.id) filter (where fv.is_completed), 0) as completed_views
    from generate_series(v_start_date, current_date, interval '1 day') as gs(day)
    left join public.film_views fv
      on fv.created_at::date = gs.day::date
      and fv.film_id in (select id from public.films where creator_id = v_creator_id)
    group by gs.day
  ) d;

  select coalesce(jsonb_agg(row_to_json(pf) order by pf.views_count desc, pf.created_at desc), '[]'::jsonb)
  into v_by_film
  from (
    select
      f.id, f.title, f.status, f.processing_status, f.poster_url, f.duration_seconds,
      f.file_size_bytes, f.views_count, f.unique_viewers_count, f.watch_time_seconds,
      f.completed_views_count, f.likes_count, f.comments_count, f.ratings_count,
      f.avg_rating, f.completion_rate, f.published_at, f.created_at
    from public.films f
    where f.creator_id = v_creator_id
  ) pf;

  return jsonb_build_object(
    'period_days', case when v_is_all_time then 0 else v_days end,
    'totals', v_totals,
    'daily', v_daily,
    'by_film', v_by_film
  );
end;
$$;

-- 6. BACKFILL REAL AGGREGATE STATS FOR ALL EXISTING FILMS RIGHT NOW!
-- ----------------------------------------------------------------------------
update public.film_views fv
set is_completed = (fv.completion_percent >= 90)
where fv.is_completed = false and fv.completion_percent >= 90;

select set_config('app.internal_stats_update', 'on', true);
update public.films f
set views_count = coalesce((select count(*)::bigint from public.film_views fv where fv.film_id = f.id), 0),
    unique_viewers_count = coalesce((select count(distinct coalesce(fv.viewer_id::text, fv.session_key))::bigint from public.film_views fv where fv.film_id = f.id), 0),
    watch_time_seconds = coalesce((select sum(fv.watched_seconds)::bigint from public.film_views fv where fv.film_id = f.id), 0),
    completed_views_count = coalesce((select count(*)::bigint from public.film_views fv where fv.film_id = f.id and fv.is_completed), 0),
    completion_rate = coalesce((select round(avg(fv.completion_percent)::numeric, 2) from public.film_views fv where fv.film_id = f.id), 0),
    likes_count = coalesce((select count(*)::bigint from public.likes l where l.film_id = f.id), 0),
    comments_count = coalesce((select count(*)::bigint from public.comments c where c.film_id = f.id), 0),
    ratings_count = coalesce((select count(*)::integer from public.reviews r where r.film_id = f.id), 0),
    avg_rating = coalesce((select round(avg(r.rating)::numeric, 2) from public.reviews r where r.film_id = f.id), 0);
select set_config('app.internal_stats_update', 'off', true);
