-- =============================================================================
-- CINEVERSE: Optional Development Sample Catalog Seed
-- Run ONLY after registering at least one creator account via /creator/register.
-- Uses bundled bespoke poster artwork located in /public/posters/.
-- =============================================================================

do $$
declare
  v_creator_id uuid;
  v_owner_id uuid;
  v_ta uuid;
  v_te uuid;
  v_ml uuid;
  v_hi uuid;
  v_drama uuid;
  v_thriller uuid;
  v_horror uuid;
  v_romance uuid;
  v_comedy uuid;
begin
  select id, user_id into v_creator_id, v_owner_id
  from public.creator_profiles
  order by created_at asc
  limit 1;

  if v_creator_id is null then
    raise exception 'Register at least one creator account at /creator/register before running seed_sample_catalog.sql.';
  end if;

  select id into v_ta from public.languages where slug = 'tamil';
  select id into v_te from public.languages where slug = 'telugu';
  select id into v_ml from public.languages where slug = 'malayalam';
  select id into v_hi from public.languages where slug = 'hindi';

  select id into v_drama from public.genres where slug = 'drama';
  select id into v_thriller from public.genres where slug = 'thriller';
  select id into v_horror from public.genres where slug = 'horror';
  select id into v_romance from public.genres where slug = 'romance';
  select id into v_comedy from public.genres where slug = 'comedy';

  insert into public.films (
    creator_id, owner_user_id, title, slug, tagline, description,
    director, language_id, genre_id, country, state, city,
    release_year, duration_seconds, age_rating,
    poster_url, thumbnail_url, video_provider, hls_playback_url,
    processing_status, has_subtitles, subtitles, awards, is_award_winning,
    is_featured_hero, status, copyright_confirmed, copyright_confirmed_at, published_at
  ) values
    (
      v_creator_id, v_owner_id,
      'Monsoon Lanterns', 'monsoon-lanterns',
      'Some departures are measured in silence, not distance.',
      'On the final evening before his coastal village harbor shuts down, an aging fisherman rows out with a single hurricane lantern to return a letter left unclaimed for twenty monsoons.',
      'Arjun Velmurugan', v_ta, v_drama, 'India', 'Tamil Nadu', 'Chennai',
      2026, 1080, 'U',
      '/posters/monsoon-lanterns.jpg', '/posters/hero-monsoon-line.jpg',
      'external_hls', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      'ready', true, '[]'::jsonb,
      '["Official Selection — South Asian Short Film Forum 2026"]'::jsonb,
      true, true, 'approved', true, now(), now() - interval '2 days'
    ),
    (
      v_creator_id, v_owner_id,
      'Glass Corridor', 'glass-corridor',
      'Thirteen floors down, the witness already knew.',
      'When a junior auditor discovers an erased signature inside a rain-soaked Hyderabad high-rise after midnight, every stairwell landing closes in on his only exit.',
      'Rohan Reddy', v_te, v_thriller, 'India', 'Telangana', 'Hyderabad',
      2026, 945, 'U/A 13+',
      '/posters/glass-corridor.jpg', '/posters/hero-monsoon-line.jpg',
      'external_hls', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      'ready', true, '[]'::jsonb,
      '[]'::jsonb,
      false, false, 'approved', true, now(), now() - interval '4 days'
    ),
    (
      v_creator_id, v_owner_id,
      'Banyan Silence', 'banyan-silence',
      'Do not relight the brass lamp after midnight.',
      'Returning to her ancestral tharavadu in Wayanad to catalog heirloom documents, a sound archivist begins capturing footsteps circling the courtyard where no one stands.',
      'Meera Menon', v_ml, v_horror, 'India', 'Kerala', 'Kochi',
      2025, 1170, 'U/A 16+',
      '/posters/banyan-silence.jpg', '/posters/hero-monsoon-line.jpg',
      'external_hls', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      'ready', true, '[]'::jsonb,
      '["Best Sound Design — Indie Midnight Showcase 2025"]'::jsonb,
      true, false, 'approved', true, now(), now() - interval '6 days'
    ),
    (
      v_creator_id, v_owner_id,
      'Last Tram to Colaba', 'last-tram-to-colaba',
      'Two strangers, one borrowed umbrella, and half an hour of rain.',
      'Stranded outside an old bookshop during an unexpected August squall in South Mumbai, two restless travelers trade half-truths before the city dries out.',
      'Devika Kapoor', v_hi, v_romance, 'India', 'Maharashtra', 'Mumbai',
      2026, 860, 'U/A 7+',
      '/posters/last-tram-to-colaba.jpg', '/posters/hero-monsoon-line.jpg',
      'external_hls', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      'ready', true, '[]'::jsonb,
      '[]'::jsonb,
      false, false, 'approved', true, now(), now() - interval '8 days'
    ),
    (
      v_creator_id, v_owner_id,
      'Sunday Projector', 'sunday-projector',
      'The reel was supposed to be a tragedy.',
      'A fiercely stubborn small-town projectionist accidentally splices a wedding tape into a serious art-house premiere — and refuses to stop the screening when the audience starts cheering.',
      'Vikram Iyer', v_hi, v_comedy, 'India', 'Karnataka', 'Bengaluru',
      2025, 780, 'U',
      '/posters/sunday-projector.jpg', '/posters/creator-studio-hero.jpg',
      'external_hls', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      'ready', true, '[]'::jsonb,
      '["Audience Choice — Independent Comedy Reels 2025"]'::jsonb,
      true, false, 'approved', true, now(), now() - interval '10 days'
    )
  on conflict (slug) do nothing;
end $$;
