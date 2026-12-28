-- =============================================================================
-- CINEVERSE: Enforce Real Video Asset & Processing Guard + Anti-Spoof Trigger
-- Ensures ONLY server-side Edge Functions (service_role) can set video_asset_id,
-- video_playback_id, hls_playback_url, and processing_status, and prevents
-- submitting/publishing films before Cloudflare Stream / Mux reports 'ready'.
-- Draft saving remains unrestricted even without video provider credentials.
-- =============================================================================

alter table public.films
  add column if not exists video_uploaded_at timestamptz,
  add column if not exists video_processing_progress numeric(5, 2) not null default 0
    check (video_processing_progress between 0 and 100);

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

  if tg_op = 'INSERT' then
    new.owner_user_id := v_creator_user;
  end if;

  -- Strict client protection (anon / authenticated):
  -- Creators can NEVER spoof video_asset_id, hls_playback_url, or processing_status = 'ready'.
  -- Those columns are mutated ONLY by Edge Functions using service_role.
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.owner_user_id <> (select auth.uid()) then
        raise exception 'You can only upload films to your own creator profile.';
      end if;
      if new.status not in ('draft', 'pending') then
        raise exception 'Submitted films must enter draft or pending review status.';
      end if;
      -- Force unverified video fields on direct client INSERT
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
      -- UPDATE guard: lock server-managed video hosting & moderation columns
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
    -- Even service_role / SQL Editor moderation cannot approve a film without a ready video stream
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

  -- Server-side quota enforcement on draft -> pending transition
  if current_user in ('authenticated', 'anon')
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
