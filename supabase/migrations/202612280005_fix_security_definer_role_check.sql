-- =============================================================================
-- CINEVERSE: Fix Role Detection Inside SECURITY DEFINER Triggers
-- Inside SECURITY DEFINER functions, `current_user` is always the definer
-- (postgres), NOT the calling API role. Check `request.jwt.claims->>'role'`
-- (and `session_user`) so PostgREST anon/authenticated calls are ALWAYS guarded,
-- while Edge Functions (service_role) and SQL Editor (postgres) can update
-- server-managed columns.
-- =============================================================================

create or replace function private.is_end_user_request()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role',
    ''
  ) in ('anon', 'authenticated')
  or session_user in ('anon', 'authenticated');
$$;

create or replace function private.guard_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_end_user_request() then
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

create or replace function private.guard_creator_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_end_user_request() then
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
  v_is_client boolean := private.is_end_user_request();
begin
  select user_id into v_creator_user
  from public.creator_profiles
  where id = new.creator_id;

  if v_creator_user is null then
    raise exception 'Invalid creator profile.';
  end if;

  if tg_op = 'INSERT' then
    new.owner_user_id := v_creator_user;
  end if;

  if v_is_client then
    if tg_op = 'INSERT' then
      if new.owner_user_id <> (select auth.uid()) then
        raise exception 'You can only upload films to your own creator profile.';
      end if;
      if new.status not in ('draft', 'pending') then
        raise exception 'Submitted films must enter draft or pending review status.';
      end if;
      new.video_asset_id := null;
      new.video_playback_id := null;
      new.hls_playback_url := null;
      new.processing_status := 'awaiting_upload';
      new.processing_error := null;
      new.video_uploaded_at := null;
      new.video_processing_progress := 0;

      if new.status = 'pending' then
        raise exception 'Upload and process your film video through Cloudflare Stream before submitting for approval.';
      end if;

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
      new.video_provider := old.video_provider;
      new.video_asset_id := old.video_asset_id;
      new.video_playback_id := old.video_playback_id;
      new.hls_playback_url := old.hls_playback_url;
      new.processing_status := old.processing_status;
      new.processing_error := old.processing_error;
      new.video_uploaded_at := old.video_uploaded_at;
      new.video_processing_progress := old.video_processing_progress;

      if new.status is distinct from old.status then
        if not (old.status in ('draft', 'rejected') and new.status = 'pending')
           and not (old.status = 'pending' and new.status = 'draft') then
          raise exception 'Only moderation can approve or reject films.';
        end if;
        if new.status = 'pending' then
          if not new.copyright_confirmed then
            raise exception 'Copyright ownership confirmation is required before submitting.';
          end if;
          if new.video_asset_id is null or char_length(trim(new.video_asset_id)) = 0 then
            raise exception 'A real uploaded video asset is required before submitting for approval.';
          end if;
          if new.processing_status <> 'ready' then
            raise exception 'Video processing is still "%". Wait until Cloudflare Stream finishes processing before submitting.',
              new.processing_status;
          end if;
          if new.hls_playback_url is null or char_length(trim(new.hls_playback_url)) = 0 then
            raise exception 'Verified HLS playback URL is missing. Check video processing status first.';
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
      new.likes_count := old.likes_count;
      new.comments_count := old.comments_count;
      new.avg_rating := old.avg_rating;
      new.ratings_count := old.ratings_count;
      new.completion_rate := old.completion_rate;
    end if;
  else
    if new.status = 'approved' and (
      new.hls_playback_url is null
      or char_length(trim(new.hls_playback_url)) = 0
      or new.processing_status <> 'ready'
    ) then
      raise exception 'Cannot approve film "%" until processing_status is "ready" and hls_playback_url is set.',
        new.title;
    end if;
  end if;

  if new.copyright_confirmed and new.copyright_confirmed_at is null then
    new.copyright_confirmed_at := now();
  end if;

  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') and new.published_at is null then
    new.published_at := now();
  end if;

  if v_is_client
     and tg_op = 'UPDATE'
     and old.status = 'draft'
     and new.status = 'pending' then
    select sp.* into v_plan
    from public.subscriptions s
    join public.subscription_plans sp on sp.id = s.plan_id
    where s.creator_id = new.creator_id and s.status in ('active', 'trialing')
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
    on conflict (creator_id, period_month) do update set uploads_limit = excluded.uploads_limit;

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
