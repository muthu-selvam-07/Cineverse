-- =============================================================================
-- CINEVERSE: Storage Buckets, Policies & Secure RPC Functions
-- =============================================================================

-- 1. Public asset buckets (posters, thumbnails, avatars, subtitles)
-- Raw film videos are NEVER stored in PostgreSQL or Storage; they go to Cloudflare Stream or Mux.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('posters', 'posters', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('thumbnails', 'thumbnails', true, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', true, 3145728, array['image/jpeg', 'image/png', 'image/webp']),
  ('subtitles', 'subtitles', true, 2097152, array['text/vtt', 'text/plain', 'application/octet-stream'])
on conflict (id) do nothing;

-- Public read access on buckets
create policy "cineverse_storage_public_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id in ('posters', 'thumbnails', 'avatars', 'subtitles'));

-- Authenticated users can upload/replace/delete ONLY inside their own <auth.uid()>/ folder.
-- Note: Storage upsert requires SELECT + INSERT + UPDATE.
create policy "cineverse_storage_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('posters', 'thumbnails', 'avatars', 'subtitles')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "cineverse_storage_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id in ('posters', 'thumbnails', 'avatars', 'subtitles')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('posters', 'thumbnails', 'avatars', 'subtitles')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "cineverse_storage_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('posters', 'thumbnails', 'avatars', 'subtitles')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- 2. RPC: become_creator
-- Securely upgrades the currently authenticated user to a Creator account,
-- creates creator_profiles, assigns default FREE subscription & monthly quota.
create or replace function public.become_creator(
  p_display_name text,
  p_full_name text default null,
  p_country text default null,
  p_state text default null,
  p_city text default null,
  p_bio text default null,
  p_avatar_url text default null
)
returns public.creator_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_clean_name text := trim(coalesce(p_display_name, ''));
  v_base_slug text;
  v_slug text;
  v_counter integer := 0;
  v_existing public.creator_profiles%rowtype;
  v_creator public.creator_profiles%rowtype;
  v_free_plan public.subscription_plans%rowtype;
  v_period date := date_trunc('month', now())::date;
begin
  if v_uid is null then
    raise exception 'Authentication required to create a filmmaker profile.';
  end if;

  if char_length(v_clean_name) < 2 then
    raise exception 'Creator display name must be at least 2 characters.';
  end if;

  -- Return existing profile idempotently if already created
  select * into v_existing from public.creator_profiles where user_id = v_uid;
  if found then
    return v_existing;
  end if;

  -- Ensure profile row exists
  insert into public.profiles (id, role, full_name, country, state, city, avatar_url)
  values (v_uid, 'creator', nullif(trim(coalesce(p_full_name, '')), ''), p_country, p_state, p_city, p_avatar_url)
  on conflict (id) do update
    set
      role = case when public.profiles.role = 'admin' then 'admin' else 'creator' end,
      full_name = coalesce(nullif(trim(coalesce(p_full_name, '')), ''), public.profiles.full_name),
      country = coalesce(p_country, public.profiles.country),
      state = coalesce(p_state, public.profiles.state),
      city = coalesce(p_city, public.profiles.city),
      avatar_url = coalesce(p_avatar_url, public.profiles.avatar_url),
      updated_at = now();

  -- Build unique slug
  v_base_slug := trim(both '-' from regexp_replace(lower(v_clean_name), '[^a-z0-9]+', '-', 'g'));
  if v_base_slug = '' then
    v_base_slug := 'filmmaker';
  end if;
  v_slug := v_base_slug;
  while exists (select 1 from public.creator_profiles where slug = v_slug) loop
    v_counter := v_counter + 1;
    v_slug := v_base_slug || '-' || v_counter::text;
  end loop;

  insert into public.creator_profiles (
    user_id, display_name, slug, avatar_url, bio, country, state, city
  ) values (
    v_uid,
    v_clean_name,
    v_slug,
    nullif(trim(coalesce(p_avatar_url, '')), ''),
    nullif(trim(coalesce(p_bio, '')), ''),
    nullif(trim(coalesce(p_country, '')), ''),
    nullif(trim(coalesce(p_state, '')), ''),
    nullif(trim(coalesce(p_city, '')), '')
  )
  returning * into v_creator;

  -- Assign FREE plan by default
  select * into v_free_plan from public.subscription_plans where code = 'free' limit 1;
  if found then
    insert into public.subscriptions (
      user_id, creator_id, plan_id, status, billing_cycle, provider,
      current_period_start, current_period_end
    ) values (
      v_uid, v_creator.id, v_free_plan.id, 'active', 'monthly', 'system',
      now(), now() + interval '100 years'
    )
    on conflict do nothing;

    insert into public.upload_quotas (
      user_id, creator_id, period_month, uploads_used, uploads_limit, bytes_used
    ) values (
      v_uid, v_creator.id, v_period, 0, v_free_plan.max_uploads_per_month, 0
    )
    on conflict (creator_id, period_month) do nothing;
  end if;

  insert into public.notifications (user_id, audience, type, title, message, link_path)
  values (
    v_uid,
    'creator',
    'welcome_creator',
    'Welcome to Cineverse Studio',
    'Your filmmaker account is ready. Upload your first short film to reach global audiences.',
    '/creator/upload'
  );

  return v_creator;
end;
$$;

revoke execute on function public.become_creator(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.become_creator(text, text, text, text, text, text, text) to authenticated;

-- 3. RPC: record_film_view
-- Records a deduplicated playback view and updates film telemetry aggregates.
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
  v_delta_watch integer := 0;
begin
  select * into v_film from public.films where id = p_film_id and status = 'approved';
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'film_not_found');
  end if;

  if char_length(trim(coalesce(p_session_key, ''))) < 6 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_session_key');
  end if;

  -- Deduplicate within a 30-minute window per session_key + film
  select id into v_recent_id
  from public.film_views
  where film_id = p_film_id
    and session_key = p_session_key
    and created_at > now() - interval '30 minutes'
  order by created_at desc
  limit 1;

  if v_recent_id is not null then
    select greatest(0, v_safe_watched - watched_seconds)
      into v_delta_watch
    from public.film_views where id = v_recent_id;

    update public.film_views
    set
      watched_seconds = greatest(watched_seconds, v_safe_watched),
      completion_percent = greatest(completion_percent, v_safe_completion),
      viewer_id = coalesce(viewer_id, v_uid)
    where id = v_recent_id;
  else
    v_delta_watch := v_safe_watched;
    insert into public.film_views (film_id, viewer_id, session_key, watched_seconds, completion_percent, device_type)
    values (p_film_id, v_uid, p_session_key, v_safe_watched, v_safe_completion, coalesce(nullif(p_device_type, ''), 'web'));
  end if;

  -- Recompute lightweight aggregates on films
  update public.films f
  set
    views_count = (select count(*)::bigint from public.film_views where film_id = p_film_id),
    unique_viewers_count = (
      select count(distinct coalesce(viewer_id::text, session_key))::bigint
      from public.film_views where film_id = p_film_id
    ),
    watch_time_seconds = f.watch_time_seconds + v_delta_watch,
    completion_rate = coalesce((select round(avg(completion_percent)::numeric, 2) from public.film_views where film_id = p_film_id), 0)
  where f.id = p_film_id;

  return jsonb_build_object('ok', true, 'deduplicated', (v_recent_id is not null));
end;
$$;

revoke execute on function public.record_film_view(uuid, text, integer, numeric, text) from public;
grant execute on function public.record_film_view(uuid, text, integer, numeric, text) to anon, authenticated;

-- 4. RPC: get_creator_quota_summary
-- Returns current creator subscription plan, live monthly quota usage, and remaining slots.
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
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_creator from public.creator_profiles where user_id = v_uid;
  if not found then
    return null;
  end if;

  select * into v_sub
  from public.subscriptions
  where creator_id = v_creator.id and status in ('active', 'trialing')
  order by created_at desc
  limit 1;

  if found then
    select * into v_plan from public.subscription_plans where id = v_sub.plan_id;
  else
    select * into v_plan from public.subscription_plans where code = 'free' limit 1;
  end if;

  insert into public.upload_quotas (user_id, creator_id, period_month, uploads_used, uploads_limit, bytes_used)
  values (v_uid, v_creator.id, v_period, 0, coalesce(v_plan.max_uploads_per_month, 2), 0)
  on conflict (creator_id, period_month) do update
    set uploads_limit = coalesce(v_plan.max_uploads_per_month, upload_quotas.uploads_limit)
  returning * into v_quota;

  return jsonb_build_object(
    'creator_id', v_creator.id,
    'plan', to_jsonb(v_plan),
    'subscription', case when v_sub.id is not null then to_jsonb(v_sub) else null end,
    'quota', jsonb_build_object(
      'period_month', v_quota.period_month,
      'uploads_used', v_quota.uploads_used,
      'uploads_limit', v_quota.uploads_limit,
      'uploads_remaining', greatest(0, v_quota.uploads_limit - v_quota.uploads_used),
      'bytes_used', v_quota.bytes_used
    )
  );
end;
$$;

revoke execute on function public.get_creator_quota_summary() from public, anon;
grant execute on function public.get_creator_quota_summary() to authenticated;

-- 5. RPC: get_creator_analytics (owner-only, period-filtered)
create or replace function public.get_creator_analytics(p_days integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_creator_id uuid;
  v_days integer := greatest(7, least(coalesce(p_days, 30), 365));
  v_daily jsonb;
  v_totals jsonb;
  v_by_film jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select id into v_creator_id from public.creator_profiles where user_id = v_uid;
  if v_creator_id is null then
    raise exception 'Creator profile not found.';
  end if;

  select jsonb_build_object(
    'total_views', coalesce(sum(f.views_count), 0),
    'unique_viewers', coalesce(sum(f.unique_viewers_count), 0),
    'total_watch_time_seconds', coalesce(sum(f.watch_time_seconds), 0),
    'avg_watch_duration_seconds', case
      when coalesce(sum(f.views_count), 0) > 0
        then round(sum(f.watch_time_seconds)::numeric / sum(f.views_count)::numeric, 0)
      else 0 end,
    'total_likes', coalesce(sum(f.likes_count), 0),
    'total_comments', coalesce(sum(f.comments_count), 0),
    'avg_completion_rate', coalesce(round(avg(nullif(f.completion_rate, 0))::numeric, 1), 0),
    'total_films', count(*),
    'published_films', count(*) filter (where f.status = 'approved'),
    'pending_films', count(*) filter (where f.status = 'pending'),
    'rejected_films', count(*) filter (where f.status = 'rejected')
  ) into v_totals
  from public.films f
  where f.creator_id = v_creator_id;

  select coalesce(jsonb_agg(row_to_json(d) order by d.day), '[]'::jsonb) into v_daily
  from (
    select
      gs.day::date as day,
      coalesce(count(fv.id), 0) as views,
      coalesce(sum(fv.watched_seconds), 0) as watch_seconds
    from generate_series(current_date - (v_days - 1), current_date, interval '1 day') as gs(day)
    left join public.film_views fv
      on fv.created_at::date = gs.day::date
     and fv.film_id in (select id from public.films where creator_id = v_creator_id)
    group by gs.day
  ) d;

  select coalesce(jsonb_agg(row_to_json(pf) order by pf.views_count desc), '[]'::jsonb) into v_by_film
  from (
    select
      f.id, f.title, f.status, f.processing_status, f.poster_url,
      f.duration_seconds, f.views_count, f.unique_viewers_count,
      f.watch_time_seconds, f.likes_count, f.comments_count,
      f.avg_rating, f.completion_rate, f.published_at, f.created_at
    from public.films f
    where f.creator_id = v_creator_id
  ) pf;

  return jsonb_build_object(
    'totals', v_totals,
    'daily', v_daily,
    'by_film', v_by_film
  );
end;
$$;

revoke execute on function public.get_creator_analytics(integer) from public, anon;
grant execute on function public.get_creator_analytics(integer) to authenticated;

-- 6. Moderation helper notes (NO public endpoint exposed!)
-- To approve or reject films from Supabase Dashboard SQL Editor (since there is no third admin portal):
--   UPDATE public.films SET status = 'approved', published_at = now() WHERE id = '<FILM_UUID>';
--   UPDATE public.films SET status = 'rejected', rejection_reason = 'Reason here' WHERE id = '<FILM_UUID>';
--   UPDATE public.films SET is_featured_hero = true WHERE id = '<FILM_UUID>';
--   UPDATE public.films SET is_award_winning = true, awards = '["Cannes Indie Selection 2026"]'::jsonb WHERE id = '<FILM_UUID>';
