-- =============================================================================
-- CINEVERSE: Initial Relational Schema, Indexes, Triggers & RLS Policies
-- Only two user-facing experiences: Viewer and Creator (no third admin portal).
-- Film approval/moderation is strictly restricted to service_role / SQL Editor.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Private non-exposed schema for privileged helper functions
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. Reference Tables: languages & genres
-- -----------------------------------------------------------------------------
create table if not exists public.languages (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  native_name text,
  iso_code text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.genres (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  sort_order integer not null default 0,
  is_featured boolean not null default false,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 2. User Profiles (linked to auth.users; authoritative role source)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'viewer' check (role in ('viewer', 'creator', 'admin')),
  full_name text,
  email text,
  avatar_url text,
  country text,
  state text,
  city text,
  preferred_language_id uuid references public.languages(id) on delete set null,
  email_notifications boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_preferred_language_id_idx on public.profiles (preferred_language_id);

-- -----------------------------------------------------------------------------
-- 3. Creator Profiles (independent filmmaker identity)
-- -----------------------------------------------------------------------------
create table if not exists public.creator_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) >= 2),
  slug text not null unique,
  avatar_url text,
  banner_url text,
  bio text,
  country text,
  state text,
  city text,
  company_name text,
  website_url text,
  social_links jsonb not null default '{}'::jsonb,
  is_verified boolean not null default false,
  followers_count integer not null default 0 check (followers_count >= 0),
  films_count integer not null default 0 check (films_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists creator_profiles_user_id_idx on public.creator_profiles (user_id);
create index if not exists creator_profiles_country_idx on public.creator_profiles (country);
create index if not exists creator_profiles_display_name_trgm_idx on public.creator_profiles using gin (display_name extensions.gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- 4. Subscription Plans (backend-configurable limits)
-- -----------------------------------------------------------------------------
create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code in ('free', 'pro', 'studio')),
  name text not null,
  description text not null,
  monthly_price_paise integer not null check (monthly_price_paise >= 0),
  yearly_price_paise integer not null check (yearly_price_paise >= 0),
  currency text not null default 'INR',
  max_uploads_per_month integer not null check (max_uploads_per_month > 0),
  max_duration_seconds integer not null check (max_duration_seconds > 0),
  max_file_size_bytes bigint not null check (max_file_size_bytes > 0),
  max_resolution text not null default '1080p',
  analytics_tier text not null default 'basic' check (analytics_tier in ('basic', 'advanced', 'studio')),
  team_seats integer not null default 1 check (team_seats >= 1),
  has_production_profile boolean not null default false,
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 5. Subscriptions, Upload Quotas & Payments
-- -----------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  creator_id uuid not null references public.creator_profiles(id) on delete cascade,
  plan_id uuid not null references public.subscription_plans(id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'past_due', 'cancelled', 'trialing', 'pending')),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'yearly')),
  provider text not null default 'razorpay' check (provider in ('system', 'razorpay')),
  provider_subscription_id text,
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null default (now() + interval '1 month'),
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subscriptions_user_id_idx on public.subscriptions (user_id);
create index if not exists subscriptions_creator_id_idx on public.subscriptions (creator_id);
create index if not exists subscriptions_plan_id_idx on public.subscriptions (plan_id);
create unique index if not exists subscriptions_one_active_per_creator_idx
  on public.subscriptions (creator_id)
  where (status in ('active', 'trialing'));

create table if not exists public.upload_quotas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  creator_id uuid not null references public.creator_profiles(id) on delete cascade,
  period_month date not null,
  uploads_used integer not null default 0 check (uploads_used >= 0),
  uploads_limit integer not null check (uploads_limit > 0),
  bytes_used bigint not null default 0 check (bytes_used >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (creator_id, period_month)
);

create index if not exists upload_quotas_user_id_idx on public.upload_quotas (user_id);
create index if not exists upload_quotas_creator_period_idx on public.upload_quotas (creator_id, period_month);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  plan_id uuid not null references public.subscription_plans(id) on delete restrict,
  provider text not null default 'razorpay' check (provider in ('razorpay')),
  provider_order_id text,
  provider_payment_id text,
  amount_paise integer not null check (amount_paise >= 0),
  currency text not null default 'INR',
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'yearly')),
  status text not null default 'created' check (status in ('created', 'paid', 'failed', 'refunded')),
  is_test_mode boolean not null default true,
  receipt text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payments_user_id_idx on public.payments (user_id);
create index if not exists payments_subscription_id_idx on public.payments (subscription_id);
create index if not exists payments_plan_id_idx on public.payments (plan_id);
create index if not exists payments_order_id_idx on public.payments (provider_order_id);

-- -----------------------------------------------------------------------------
-- 6. Films (NO raw video binaries stored in Postgres!)
-- -----------------------------------------------------------------------------
create table if not exists public.films (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creator_profiles(id) on delete cascade,
  owner_user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 1),
  slug text not null unique,
  tagline text,
  description text not null,
  director text not null,
  writer text,
  cinematographer text,
  editor text,
  music_composer text,
  cast_crew jsonb not null default '[]'::jsonb,
  language_id uuid not null references public.languages(id) on delete restrict,
  genre_id uuid not null references public.genres(id) on delete restrict,
  secondary_genre_ids uuid[] not null default '{}'::uuid[],
  country text not null,
  state text,
  city text,
  release_year integer not null check (release_year between 1900 and 2100),
  duration_seconds integer not null check (duration_seconds > 0),
  age_rating text not null default 'U/A 13+' check (age_rating in ('U', 'U/A 7+', 'U/A 13+', 'U/A 16+', 'A')),
  poster_url text,
  poster_path text,
  thumbnail_url text,
  thumbnail_path text,
  video_provider text not null default 'cloudflare_stream'
    check (video_provider in ('cloudflare_stream', 'mux', 'external_hls')),
  video_asset_id text,
  video_playback_id text,
  hls_playback_url text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes > 0),
  resolution_label text not null default '1080p',
  aspect_ratio text not null default '2.39:1',
  processing_status text not null default 'awaiting_upload'
    check (processing_status in ('awaiting_upload', 'uploading', 'processing', 'ready', 'errored')),
  processing_error text,
  subtitles jsonb not null default '[]'::jsonb,
  has_subtitles boolean not null default false,
  awards jsonb not null default '[]'::jsonb,
  is_award_winning boolean not null default false,
  is_featured_hero boolean not null default false,
  status text not null default 'pending'
    check (status in ('draft', 'pending', 'approved', 'rejected')),
  rejection_reason text,
  copyright_confirmed boolean not null default false,
  copyright_confirmed_at timestamptz,
  views_count bigint not null default 0 check (views_count >= 0),
  unique_viewers_count bigint not null default 0 check (unique_viewers_count >= 0),
  watch_time_seconds bigint not null default 0 check (watch_time_seconds >= 0),
  likes_count bigint not null default 0 check (likes_count >= 0),
  comments_count bigint not null default 0 check (comments_count >= 0),
  avg_rating numeric(3, 2) not null default 0 check (avg_rating between 0 and 5),
  ratings_count integer not null default 0 check (ratings_count >= 0),
  completion_rate numeric(5, 2) not null default 0 check (completion_rate between 0 and 100),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists films_creator_id_idx on public.films (creator_id);
create index if not exists films_owner_user_id_idx on public.films (owner_user_id);
create index if not exists films_language_id_idx on public.films (language_id);
create index if not exists films_genre_id_idx on public.films (genre_id);
create index if not exists films_status_published_idx on public.films (status, published_at desc) where (status = 'approved');
create index if not exists films_status_views_idx on public.films (status, views_count desc) where (status = 'approved');
create index if not exists films_status_rating_idx on public.films (status, avg_rating desc) where (status = 'approved');
create index if not exists films_location_idx on public.films (country, state, city);
create index if not exists films_release_year_idx on public.films (release_year desc);
create index if not exists films_duration_idx on public.films (duration_seconds);
create index if not exists films_title_trgm_idx on public.films using gin (title extensions.gin_trgm_ops);
create index if not exists films_director_trgm_idx on public.films using gin (director extensions.gin_trgm_ops);
create index if not exists films_video_asset_id_idx on public.films (video_asset_id) where (video_asset_id is not null);
create index if not exists films_hero_idx on public.films (is_featured_hero) where (status = 'approved' and is_featured_hero = true);
create index if not exists films_award_idx on public.films (is_award_winning) where (status = 'approved' and is_award_winning = true);

-- -----------------------------------------------------------------------------
-- 7. Engagement & Telemetry Tables
-- -----------------------------------------------------------------------------
create table if not exists public.film_views (
  id bigint generated always as identity primary key,
  film_id uuid not null references public.films(id) on delete cascade,
  viewer_id uuid references public.profiles(id) on delete set null,
  session_key text not null,
  watched_seconds integer not null default 0 check (watched_seconds >= 0),
  completion_percent numeric(5, 2) not null default 0 check (completion_percent between 0 and 100),
  device_type text not null default 'web',
  country_code text,
  created_at timestamptz not null default now()
);

create index if not exists film_views_film_id_created_idx on public.film_views (film_id, created_at desc);
create index if not exists film_views_viewer_id_idx on public.film_views (viewer_id);
create index if not exists film_views_dedupe_idx on public.film_views (film_id, session_key, created_at desc);

create table if not exists public.watch_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  film_id uuid not null references public.films(id) on delete cascade,
  progress_seconds integer not null default 0 check (progress_seconds >= 0),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  completion_percent numeric(5, 2) not null default 0 check (completion_percent between 0 and 100),
  is_completed boolean not null default false,
  last_watched_at timestamptz not null default now(),
  unique (user_id, film_id)
);

create index if not exists watch_history_user_last_idx on public.watch_history (user_id, last_watched_at desc);
create index if not exists watch_history_film_id_idx on public.watch_history (film_id);

create table if not exists public.watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  film_id uuid not null references public.films(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, film_id)
);

create index if not exists watchlists_user_id_idx on public.watchlists (user_id, created_at desc);
create index if not exists watchlists_film_id_idx on public.watchlists (film_id);

create table if not exists public.likes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  film_id uuid not null references public.films(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, film_id)
);

create index if not exists likes_user_id_idx on public.likes (user_id, created_at desc);
create index if not exists likes_film_id_idx on public.likes (film_id);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  film_id uuid not null references public.films(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  is_edited boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists comments_film_id_created_idx on public.comments (film_id, created_at desc);
create index if not exists comments_user_id_idx on public.comments (user_id);
create index if not exists comments_parent_id_idx on public.comments (parent_id);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  film_id uuid not null references public.films(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  headline text check (headline is null or char_length(headline) <= 140),
  body text check (body is null or char_length(body) <= 3000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, film_id)
);

create index if not exists reviews_film_id_idx on public.reviews (film_id, created_at desc);
create index if not exists reviews_user_id_idx on public.reviews (user_id);

create table if not exists public.follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles(id) on delete cascade,
  creator_id uuid not null references public.creator_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (follower_id, creator_id)
);

create index if not exists follows_follower_id_idx on public.follows (follower_id);
create index if not exists follows_creator_id_idx on public.follows (creator_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  audience text not null default 'viewer' check (audience in ('viewer', 'creator')),
  type text not null,
  title text not null,
  message text not null,
  link_path text,
  is_read boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx on public.notifications (user_id, is_read, created_at desc);

create table if not exists public.film_reports (
  id uuid primary key default gen_random_uuid(),
  film_id uuid not null references public.films(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (reason in ('copyright', 'inappropriate', 'misleading', 'audio_video_issue', 'spam', 'other')),
  details text check (details is null or char_length(details) <= 1500),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now()
);

create index if not exists film_reports_film_id_idx on public.film_reports (film_id);
create index if not exists film_reports_reporter_id_idx on public.film_reports (reporter_id);

-- -----------------------------------------------------------------------------
-- 8. Utility Triggers: updated_at, handle_new_user, security guards, counters
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

drop trigger if exists trg_creator_profiles_updated_at on public.creator_profiles;
create trigger trg_creator_profiles_updated_at before update on public.creator_profiles
  for each row execute function private.set_updated_at();

drop trigger if exists trg_subscription_plans_updated_at on public.subscription_plans;
create trigger trg_subscription_plans_updated_at before update on public.subscription_plans
  for each row execute function private.set_updated_at();

drop trigger if exists trg_subscriptions_updated_at on public.subscriptions;
create trigger trg_subscriptions_updated_at before update on public.subscriptions
  for each row execute function private.set_updated_at();

drop trigger if exists trg_upload_quotas_updated_at on public.upload_quotas;
create trigger trg_upload_quotas_updated_at before update on public.upload_quotas
  for each row execute function private.set_updated_at();

drop trigger if exists trg_payments_updated_at on public.payments;
create trigger trg_payments_updated_at before update on public.payments
  for each row execute function private.set_updated_at();

drop trigger if exists trg_films_updated_at on public.films;
create trigger trg_films_updated_at before update on public.films
  for each row execute function private.set_updated_at();

drop trigger if exists trg_comments_updated_at on public.comments;
create trigger trg_comments_updated_at before update on public.comments
  for each row execute function private.set_updated_at();

drop trigger if exists trg_reviews_updated_at on public.reviews;
create trigger trg_reviews_updated_at before update on public.reviews
  for each row execute function private.set_updated_at();

-- Automatically provision viewer profile on Auth signup.
-- SECURITY: Always assigns role='viewer'; never trusts raw_user_meta_data for authorization!
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, full_name, email, avatar_url)
  values (
    new.id,
    'viewer',
    nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', '')), ''),
    new.email,
    nullif(trim(coalesce(new.raw_user_meta_data->>'avatar_url', '')), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Guard profiles.role against client privilege escalation
create or replace function private.guard_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and new.role <> 'viewer' then
      raise exception 'Role escalation is not permitted.';
    end if;
    if tg_op = 'UPDATE' and new.role is distinct from old.role then
      raise exception 'Cannot modify role directly.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_columns on public.profiles;
create trigger trg_guard_profile_columns before insert or update on public.profiles
  for each row execute function private.guard_profile_columns();

-- Guard creator_profiles privileged columns
create or replace function private.guard_creator_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.is_verified := false;
      new.followers_count := 0;
      new.films_count := 0;
    else
      new.is_verified := old.is_verified;
      new.followers_count := old.followers_count;
      new.films_count := old.films_count;
      new.user_id := old.user_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_creator_profile_columns on public.creator_profiles;
create trigger trg_guard_creator_profile_columns before insert or update on public.creator_profiles
  for each row execute function private.guard_creator_profile_columns();

-- Guard films moderation/metrics columns AND enforce server-side subscription quotas on submission
create or replace function private.guard_and_enforce_film()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.subscription_plans%rowtype;
  v_period date := date_trunc('month', now())::date;
  v_quota public.upload_quotas%rowtype;
  v_creator_user uuid;
begin
  select user_id into v_creator_user
  from public.creator_profiles
  where id = new.creator_id;

  if v_creator_user is null then
    raise exception 'Invalid creator profile.';
  end if;

  -- Enforce ownership link integrity
  if tg_op = 'INSERT' then
    new.owner_user_id := v_creator_user;
  end if;

  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.owner_user_id <> (select auth.uid()) then
        raise exception 'You can only upload films to your own creator profile.';
      end if;
      if new.status not in ('draft', 'pending') then
        raise exception 'Submitted films must enter draft or pending review status.';
      end if;
      if new.status = 'pending' and not new.copyright_confirmed then
        raise exception 'Copyright ownership confirmation is required before submitting.';
      end if;
      -- Zero out privileged columns
      new.is_featured_hero := false;
      new.is_award_winning := false;
      new.rejection_reason := null;
      new.published_at := null;
      new.views_count := 0;
      new.unique_viewers_count := 0;
      new.watch_time_seconds := 0;
      new.likes_count := 0;
      new.comments_count := 0;
      new.avg_rating := 0;
      new.ratings_count := 0;
      new.completion_rate := 0;
    else
      -- UPDATE guard: preserve privileged moderation & counter columns
      if new.status is distinct from old.status then
        if not (old.status in ('draft', 'rejected') and new.status = 'pending')
           and not (old.status = 'pending' and new.status = 'draft') then
          raise exception 'Only moderation can approve or reject films.';
        end if;
        if new.status = 'pending' and not new.copyright_confirmed then
          raise exception 'Copyright ownership confirmation is required before submitting.';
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
      new.likes_count := old.likes_count;
      new.comments_count := old.comments_count;
      new.avg_rating := old.avg_rating;
      new.ratings_count := old.ratings_count;
      new.completion_rate := old.completion_rate;
    end if;
  end if;

  if new.copyright_confirmed and new.copyright_confirmed_at is null then
    new.copyright_confirmed_at := now();
  end if;

  -- Set published_at when moderation approves
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') and new.published_at is null then
    new.published_at := now();
  end if;

  -- Server-side quota & plan-limit enforcement on non-draft film INSERT (and draft -> pending)
  if current_user in ('authenticated', 'anon') and (
       (tg_op = 'INSERT' and new.status = 'pending') or
       (tg_op = 'UPDATE' and old.status = 'draft' and new.status = 'pending')
     ) then
    select sp.* into v_plan
    from public.subscriptions s
    join public.subscription_plans sp on sp.id = s.plan_id
    where s.creator_id = new.creator_id
      and s.status in ('active', 'trialing')
    order by s.created_at desc
    limit 1;

    if not found then
      select * into v_plan from public.subscription_plans where code = 'free' limit 1;
    end if;

    if not found then
      raise exception 'No active subscription plan configuration found.';
    end if;

    if new.duration_seconds > v_plan.max_duration_seconds then
      raise exception 'Film duration (%s) exceeds your % plan limit (%s).',
        new.duration_seconds, v_plan.name, v_plan.max_duration_seconds;
    end if;

    if new.file_size_bytes is not null and new.file_size_bytes > v_plan.max_file_size_bytes then
      raise exception 'Film file size exceeds your % plan maximum (% bytes).',
        v_plan.name, v_plan.max_file_size_bytes;
    end if;

    insert into public.upload_quotas (user_id, creator_id, period_month, uploads_used, uploads_limit, bytes_used)
    values (new.owner_user_id, new.creator_id, v_period, 0, v_plan.max_uploads_per_month, 0)
    on conflict (creator_id, period_month) do update
      set uploads_limit = excluded.uploads_limit;

    select * into v_quota
    from public.upload_quotas
    where creator_id = new.creator_id and period_month = v_period
    for update;

    if v_quota.uploads_used >= v_plan.max_uploads_per_month then
      raise exception 'Monthly upload quota reached (% / % on % plan). Upgrade to upload more films.',
        v_quota.uploads_used, v_plan.max_uploads_per_month, v_plan.name;
    end if;

    update public.upload_quotas
    set uploads_used = uploads_used + 1,
        bytes_used = bytes_used + coalesce(new.file_size_bytes, 0),
        uploads_limit = v_plan.max_uploads_per_month
    where id = v_quota.id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_and_enforce_film on public.films;
create trigger trg_guard_and_enforce_film before insert or update on public.films
  for each row execute function private.guard_and_enforce_film();

-- Keep creator_profiles.films_count accurate (counts approved films only)
create or replace function private.sync_creator_films_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_creator_id uuid;
begin
  v_creator_id := coalesce(new.creator_id, old.creator_id);
  update public.creator_profiles cp
  set films_count = (
    select count(*)::integer from public.films f
    where f.creator_id = v_creator_id and f.status = 'approved'
  )
  where cp.id = v_creator_id;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_creator_films_count on public.films;
create trigger trg_sync_creator_films_count after insert or update or delete on public.films
  for each row execute function private.sync_creator_films_count();

-- Keep creator notifications on approval / rejection
create or replace function private.notify_film_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from new.status and new.status in ('approved', 'rejected') then
    insert into public.notifications (user_id, audience, type, title, message, link_path, metadata)
    values (
      new.owner_user_id,
      'creator',
      case when new.status = 'approved' then 'film_approved' else 'film_rejected' end,
      case when new.status = 'approved' then 'Film Approved & Live' else 'Film Needs Revisions' end,
      case when new.status = 'approved'
        then format('"%s" is now live on Cineverse.', new.title)
        else format('"%s" was not approved. %s', new.title, coalesce(new.rejection_reason, 'Please review our submission guidelines.'))
      end,
      case when new.status = 'approved' then '/film/' || new.id::text else '/creator/films' end,
      jsonb_build_object('film_id', new.id, 'status', new.status)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_film_status_change on public.films;
create trigger trg_notify_film_status_change after update of status on public.films
  for each row execute function private.notify_film_status_change();

-- Maintain likes_count
create or replace function private.sync_likes_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_film_id uuid := coalesce(new.film_id, old.film_id);
begin
  update public.films
  set likes_count = (select count(*)::bigint from public.likes where film_id = v_film_id)
  where id = v_film_id;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_likes_count on public.likes;
create trigger trg_sync_likes_count after insert or delete on public.likes
  for each row execute function private.sync_likes_count();

-- Maintain comments_count
create or replace function private.sync_comments_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_film_id uuid := coalesce(new.film_id, old.film_id);
begin
  update public.films
  set comments_count = (select count(*)::bigint from public.comments where film_id = v_film_id)
  where id = v_film_id;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_comments_count on public.comments;
create trigger trg_sync_comments_count after insert or delete on public.comments
  for each row execute function private.sync_comments_count();

-- Maintain avg_rating & ratings_count
create or replace function private.sync_reviews_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_film_id uuid := coalesce(new.film_id, old.film_id);
begin
  update public.films
  set
    avg_rating = coalesce((select round(avg(rating)::numeric, 2) from public.reviews where film_id = v_film_id), 0),
    ratings_count = (select count(*)::integer from public.reviews where film_id = v_film_id)
  where id = v_film_id;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_reviews_stats on public.reviews;
create trigger trg_sync_reviews_stats after insert or update or delete on public.reviews
  for each row execute function private.sync_reviews_stats();

-- Maintain followers_count + creator notification on new follower
create or replace function private.sync_followers_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_creator_id uuid := coalesce(new.creator_id, old.creator_id);
  v_creator_owner uuid;
begin
  update public.creator_profiles
  set followers_count = (select count(*)::integer from public.follows where creator_id = v_creator_id)
  where id = v_creator_id;

  if tg_op = 'INSERT' then
    select user_id into v_creator_owner from public.creator_profiles where id = new.creator_id;
    if v_creator_owner is not null and v_creator_owner <> new.follower_id then
      insert into public.notifications (user_id, audience, type, title, message, link_path, metadata)
      values (
        v_creator_owner,
        'creator',
        'new_follower',
        'New Follower',
        'A viewer started following your filmmaker profile.',
        '/creator/analytics',
        jsonb_build_object('follower_id', new.follower_id)
      );
    end if;
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_followers_count on public.follows;
create trigger trg_sync_followers_count after insert or delete on public.follows
  for each row execute function private.sync_followers_count();

-- -----------------------------------------------------------------------------
-- 9. Grants & Row Level Security (RLS)
-- -----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select on public.languages, public.genres, public.subscription_plans, public.creator_profiles, public.films, public.comments, public.reviews to anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant insert, update, delete on public.creator_profiles to authenticated;
grant insert, update, delete on public.films to authenticated;
grant select, insert, update, delete on public.watch_history, public.watchlists, public.likes, public.comments, public.reviews, public.follows to authenticated;
grant select, update, delete on public.notifications to authenticated;
grant select on public.subscriptions, public.upload_quotas, public.payments to authenticated;
grant select on public.film_views to authenticated;
grant insert, select on public.film_reports to authenticated;

-- Enable RLS on EVERY public table
alter table public.languages enable row level security;
alter table public.genres enable row level security;
alter table public.profiles enable row level security;
alter table public.creator_profiles enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.upload_quotas enable row level security;
alter table public.payments enable row level security;
alter table public.films enable row level security;
alter table public.film_views enable row level security;
alter table public.watch_history enable row level security;
alter table public.watchlists enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.reviews enable row level security;
alter table public.follows enable row level security;
alter table public.notifications enable row level security;
alter table public.film_reports enable row level security;

-- Reference tables (public read)
create policy "languages_public_read" on public.languages
  for select to anon, authenticated using (is_active = true);

create policy "genres_public_read" on public.genres
  for select to anon, authenticated using (true);

create policy "subscription_plans_public_read" on public.subscription_plans
  for select to anon, authenticated using (is_active = true);

-- Profiles (users can only read/update their own profile)
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id and role = 'viewer');

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Creator profiles (public catalog read; owners manage own row)
create policy "creator_profiles_public_read" on public.creator_profiles
  for select to anon, authenticated using (true);

create policy "creator_profiles_insert_own" on public.creator_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "creator_profiles_update_own" on public.creator_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "creator_profiles_delete_own" on public.creator_profiles
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Subscriptions, quotas & payments (owner read-only; mutations strictly server-side / Edge Functions)
create policy "subscriptions_select_own" on public.subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "upload_quotas_select_own" on public.upload_quotas
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "payments_select_own" on public.payments
  for select to authenticated using ((select auth.uid()) = user_id);

-- Films (public reads ONLY approved films; creators read/manage ONLY their own)
create policy "films_public_read_approved" on public.films
  for select to anon, authenticated using (status = 'approved');

create policy "films_creator_read_own" on public.films
  for select to authenticated using ((select auth.uid()) = owner_user_id);

create policy "films_creator_insert_own" on public.films
  for insert to authenticated
  with check (
    (select auth.uid()) = owner_user_id
    and exists (
      select 1 from public.creator_profiles cp
      where cp.id = creator_id and cp.user_id = (select auth.uid())
    )
    and status in ('draft', 'pending')
  );

create policy "films_creator_update_own" on public.films
  for update to authenticated
  using ((select auth.uid()) = owner_user_id)
  with check ((select auth.uid()) = owner_user_id);

create policy "films_creator_delete_own" on public.films
  for delete to authenticated using ((select auth.uid()) = owner_user_id);

-- Film views (creators read telemetry for their own films; writes go through record_film_view RPC)
create policy "film_views_creator_read_own" on public.film_views
  for select to authenticated
  using (
    exists (
      select 1 from public.films f
      where f.id = film_id and f.owner_user_id = (select auth.uid())
    )
  );

-- Watch history (private to user)
create policy "watch_history_own_all" on public.watch_history
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Watchlists (private to user)
create policy "watchlists_own_all" on public.watchlists
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Likes (user reads/manages own likes; aggregate likes_count exposed on films)
create policy "likes_select_own" on public.likes
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "likes_insert_own" on public.likes
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "likes_delete_own" on public.likes
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Comments (public read on approved films; creators can read on own films; owners edit/delete own)
create policy "comments_read_visible" on public.comments
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.films f
      where f.id = film_id and f.status = 'approved'
    )
  );

create policy "comments_creator_read_own_films" on public.comments
  for select to authenticated
  using (
    exists (
      select 1 from public.films f
      where f.id = film_id and f.owner_user_id = (select auth.uid())
    )
  );

create policy "comments_insert_own" on public.comments
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.films f
      where f.id = film_id and f.status = 'approved'
    )
  );

create policy "comments_update_own" on public.comments
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "comments_delete_own" on public.comments
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Reviews (public read on approved films; users manage own review)
create policy "reviews_read_approved" on public.reviews
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.films f
      where f.id = film_id and f.status = 'approved'
    )
  );

create policy "reviews_insert_own" on public.reviews
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.films f
      where f.id = film_id and f.status = 'approved'
    )
  );

create policy "reviews_update_own" on public.reviews
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "reviews_delete_own" on public.reviews
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Follows (users read/manage own follows; public sees follower counts on creator_profiles)
create policy "follows_select_own" on public.follows
  for select to authenticated using ((select auth.uid()) = follower_id);

create policy "follows_insert_own" on public.follows
  for insert to authenticated with check ((select auth.uid()) = follower_id);

create policy "follows_delete_own" on public.follows
  for delete to authenticated using ((select auth.uid()) = follower_id);

-- Notifications (strictly private to recipient)
create policy "notifications_select_own" on public.notifications
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "notifications_update_own" on public.notifications
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "notifications_delete_own" on public.notifications
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Film reports (users submit and view their own reports only)
create policy "film_reports_select_own" on public.film_reports
  for select to authenticated using ((select auth.uid()) = reporter_id);

create policy "film_reports_insert_own" on public.film_reports
  for insert to authenticated
  with check ((select auth.uid()) = reporter_id);

-- Public-safe author lookup view (exposes ONLY display name & avatar for comments/reviews, never email)
create or replace view public.public_member_profiles
with (security_invoker = false) as
select
  p.id,
  coalesce(cp.display_name, p.full_name, 'Cineverse Member') as display_name,
  coalesce(cp.avatar_url, p.avatar_url) as avatar_url,
  (cp.id is not null) as is_creator
from public.profiles p
left join public.creator_profiles cp on cp.user_id = p.id;

grant select on public.public_member_profiles to anon, authenticated;
