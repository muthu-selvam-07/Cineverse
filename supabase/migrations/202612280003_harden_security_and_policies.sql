-- Replace SECURITY DEFINER view with RLS-protected synced table (public-safe columns only)
drop view if exists public.public_member_profiles;

create table if not exists public.public_member_profiles (
  id uuid primary key references public.profiles(id) on delete cascade,
  display_name text not null default 'Cineverse Member',
  avatar_url text,
  is_creator boolean not null default false
);

grant select on public.public_member_profiles to anon, authenticated;
alter table public.public_member_profiles enable row level security;

create policy "public_member_profiles_read" on public.public_member_profiles
  for select to anon, authenticated using (true);

create or replace function private.sync_public_member_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  if tg_table_name = 'profiles' then
    v_user_id := new.id;
  else
    v_user_id := coalesce(new.user_id, old.user_id);
  end if;

  if not exists (select 1 from public.profiles where id = v_user_id) then
    return coalesce(new, old);
  end if;

  insert into public.public_member_profiles (id, display_name, avatar_url, is_creator)
  select
    p.id,
    coalesce(cp.display_name, p.full_name, 'Cineverse Member'),
    coalesce(cp.avatar_url, p.avatar_url),
    (cp.id is not null)
  from public.profiles p
  left join public.creator_profiles cp on cp.user_id = p.id
  where p.id = v_user_id
  on conflict (id) do update set
    display_name = excluded.display_name,
    avatar_url = excluded.avatar_url,
    is_creator = excluded.is_creator;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_pub_member_from_profiles on public.profiles;
create trigger trg_sync_pub_member_from_profiles after insert or update of full_name, avatar_url on public.profiles
  for each row execute function private.sync_public_member_profile();

drop trigger if exists trg_sync_pub_member_from_creators on public.creator_profiles;
create trigger trg_sync_pub_member_from_creators after insert or update of display_name, avatar_url or delete on public.creator_profiles
  for each row execute function private.sync_public_member_profile();

-- Merge duplicate permissive SELECT policies for authenticated role
drop policy if exists "films_public_read_approved" on public.films;
drop policy if exists "films_creator_read_own" on public.films;

create policy "films_select_anon" on public.films
  for select to anon using (status = 'approved');

create policy "films_select_authenticated" on public.films
  for select to authenticated
  using (status = 'approved' or (select auth.uid()) = owner_user_id);

drop policy if exists "comments_read_visible" on public.comments;
drop policy if exists "comments_creator_read_own_films" on public.comments;

create policy "comments_select_anon" on public.comments
  for select to anon
  using (exists (select 1 from public.films f where f.id = film_id and f.status = 'approved'));

create policy "comments_select_authenticated" on public.comments
  for select to authenticated
  using (exists (select 1 from public.films f where f.id = film_id and (f.status = 'approved' or f.owner_user_id = (select auth.uid()))));

-- Switch get_creator_analytics to SECURITY INVOKER
create or replace function public.get_creator_analytics(p_days integer default 30)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_creator_id uuid;
  v_days integer := greatest(7, least(coalesce(p_days, 30), 365));
  v_daily jsonb; v_totals jsonb; v_by_film jsonb;
begin
  if v_uid is null then raise exception 'Authentication required.'; end if;
  select id into v_creator_id from public.creator_profiles where user_id = v_uid;
  if v_creator_id is null then raise exception 'Creator profile not found.'; end if;

  select jsonb_build_object(
    'total_views', coalesce(sum(f.views_count), 0),
    'unique_viewers', coalesce(sum(f.unique_viewers_count), 0),
    'total_watch_time_seconds', coalesce(sum(f.watch_time_seconds), 0),
    'avg_watch_duration_seconds', case when coalesce(sum(f.views_count), 0) > 0 then round(sum(f.watch_time_seconds)::numeric / sum(f.views_count)::numeric, 0) else 0 end,
    'total_likes', coalesce(sum(f.likes_count), 0),
    'total_comments', coalesce(sum(f.comments_count), 0),
    'avg_completion_rate', coalesce(round(avg(nullif(f.completion_rate, 0))::numeric, 1), 0),
    'total_films', count(*),
    'published_films', count(*) filter (where f.status = 'approved'),
    'pending_films', count(*) filter (where f.status = 'pending'),
    'rejected_films', count(*) filter (where f.status = 'rejected')
  ) into v_totals from public.films f where f.creator_id = v_creator_id;

  select coalesce(jsonb_agg(row_to_json(d) order by d.day), '[]'::jsonb) into v_daily from (
    select gs.day::date as day, coalesce(count(fv.id), 0) as views, coalesce(sum(fv.watched_seconds), 0) as watch_seconds
    from generate_series(current_date - (v_days - 1), current_date, interval '1 day') as gs(day)
    left join public.film_views fv on fv.created_at::date = gs.day::date
      and fv.film_id in (select id from public.films where creator_id = v_creator_id)
    group by gs.day
  ) d;

  select coalesce(jsonb_agg(row_to_json(pf) order by pf.views_count desc), '[]'::jsonb) into v_by_film from (
    select f.id, f.title, f.status, f.processing_status, f.poster_url, f.duration_seconds,
      f.views_count, f.unique_viewers_count, f.watch_time_seconds, f.likes_count,
      f.comments_count, f.avg_rating, f.completion_rate, f.published_at, f.created_at
    from public.films f where f.creator_id = v_creator_id
  ) pf;

  return jsonb_build_object('totals', v_totals, 'daily', v_daily, 'by_film', v_by_film);
end;
$$;
