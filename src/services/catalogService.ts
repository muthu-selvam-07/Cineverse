import { ensureSupabaseConfigured, isSupabaseConfigured, supabase } from '../lib/supabase';
import { getPlaybackSessionKey } from '../lib/session';
import type {
  CommentItem,
  CreatorProfile,
  ExploreFilters,
  FilmWithRelations,
  Genre,
  Language,
  NotificationItem,
  ReviewItem,
  WatchHistoryItem,
  WatchlistItem,
} from '../types/database';

const FILM_SELECT = `
  *,
  language:languages(id, name, slug, native_name),
  genre:genres(id, name, slug),
  creator:creator_profiles(id, display_name, slug, avatar_url, is_verified, city, country, followers_count)
`;

export interface HomeCatalogData {
  heroFilm: FilmWithRelations | null;
  trending: FilmWithRelations[];
  recentlyReleased: FilmWithRelations[];
  mostWatched: FilmWithRelations[];
  byLanguage: Record<string, FilmWithRelations[]>;
  byGenre: Record<string, FilmWithRelations[]>;
  awardWinning: FilmWithRelations[];
  filmmakers: CreatorProfile[];
}

export async function fetchReferenceTaxonomies(): Promise<{
  languages: Language[];
  genres: Genre[];
}> {
  if (!isSupabaseConfigured) {
    return { languages: [], genres: [] };
  }
  const [langRes, genreRes] = await Promise.all([
    supabase.from('languages').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
    supabase.from('genres').select('*').order('sort_order', { ascending: true }),
  ]);
  return {
    languages: (langRes.data as Language[] | null) ?? [],
    genres: (genreRes.data as Genre[] | null) ?? [],
  };
}

export async function fetchHomeCatalog(): Promise<HomeCatalogData> {
  if (!isSupabaseConfigured) {
    return {
      heroFilm: null,
      trending: [],
      recentlyReleased: [],
      mostWatched: [],
      byLanguage: {},
      byGenre: {},
      awardWinning: [],
      filmmakers: [],
    };
  }

  const [filmsRes, creatorsRes] = await Promise.all([
    supabase
      .from('films')
      .select(FILM_SELECT)
      .eq('status', 'approved')
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(120),
    supabase
      .from('creator_profiles')
      .select('*')
      .order('followers_count', { ascending: false })
      .order('films_count', { ascending: false })
      .limit(12),
  ]);

  if (filmsRes.error) throw new Error(filmsRes.error.message);

  const allFilms = (filmsRes.data as FilmWithRelations[] | null) ?? [];
  const filmmakers = (creatorsRes.data as CreatorProfile[] | null) ?? [];

  const heroFilm =
    allFilms.find((f) => f.is_featured_hero) ??
    allFilms.find((f) => f.is_award_winning) ??
    allFilms[0] ??
    null;

  const recentlyReleased = [...allFilms]
    .sort((a, b) => new Date(b.published_at ?? b.created_at).getTime() - new Date(a.published_at ?? a.created_at).getTime())
    .slice(0, 12);

  const mostWatched = [...allFilms]
    .sort((a, b) => Number(b.views_count) - Number(a.views_count))
    .slice(0, 12);

  const trending = [...allFilms]
    .sort((a, b) => {
      const scoreA = Number(a.views_count) * 1.2 + Number(a.likes_count) * 6 + Number(a.avg_rating) * 40;
      const scoreB = Number(b.views_count) * 1.2 + Number(b.likes_count) * 6 + Number(b.avg_rating) * 40;
      return scoreB - scoreA;
    })
    .slice(0, 12);

  const languageSlugs = ['tamil', 'telugu', 'malayalam', 'hindi'];
  const byLanguage: Record<string, FilmWithRelations[]> = {};
  for (const slug of languageSlugs) {
    byLanguage[slug] = allFilms.filter((f) => f.language?.slug === slug).slice(0, 10);
  }

  const genreSlugs = ['horror', 'thriller', 'romance', 'comedy'];
  const byGenre: Record<string, FilmWithRelations[]> = {};
  for (const slug of genreSlugs) {
    byGenre[slug] = allFilms.filter((f) => f.genre?.slug === slug).slice(0, 10);
  }

  const awardWinning = allFilms.filter((f) => f.is_award_winning).slice(0, 10);

  return {
    heroFilm,
    trending,
    recentlyReleased,
    mostWatched,
    byLanguage,
    byGenre,
    awardWinning,
    filmmakers,
  };
}

export async function fetchCollectionFilms(
  mode: 'trending' | 'latest'
): Promise<FilmWithRelations[]> {
  if (!isSupabaseConfigured) return [];
  let query = supabase.from('films').select(FILM_SELECT).eq('status', 'approved');
  if (mode === 'latest') {
    query = query.order('published_at', { ascending: false, nullsFirst: false });
  } else {
    query = query.order('views_count', { ascending: false }).order('likes_count', { ascending: false });
  }
  const { data, error } = await query.limit(48);
  if (error) throw new Error(error.message);
  return (data as FilmWithRelations[] | null) ?? [];
}

export async function fetchFilterOptions(): Promise<{
  countries: string[];
  states: string[];
  cities: string[];
  years: number[];
}> {
  if (!isSupabaseConfigured) {
    return { countries: [], states: [], cities: [], years: [] };
  }
  const { data } = await supabase
    .from('films')
    .select('country, state, city, release_year')
    .eq('status', 'approved')
    .limit(500);

  const rows = (data as Array<{ country: string; state: string | null; city: string | null; release_year: number }> | null) ?? [];
  const countries = Array.from(new Set(rows.map((r) => r.country).filter(Boolean))).sort();
  const states = Array.from(new Set(rows.map((r) => r.state).filter((x): x is string => Boolean(x)))).sort();
  const cities = Array.from(new Set(rows.map((r) => r.city).filter((x): x is string => Boolean(x)))).sort();
  const years = Array.from(new Set(rows.map((r) => r.release_year).filter(Boolean))).sort((a, b) => b - a);
  return { countries, states, cities, years };
}

export async function searchAndFilterFilms(
  filters: ExploreFilters,
  languages: Language[],
  genres: Genre[]
): Promise<FilmWithRelations[]> {
  if (!isSupabaseConfigured) return [];

  let query = supabase.from('films').select(FILM_SELECT).eq('status', 'approved');

  const trimmed = filters.query.trim();
  if (trimmed) {
    const pattern = `%${trimmed.replace(/[,%()]/g, ' ')}%`;
    if (filters.searchBy === 'title') {
      query = query.ilike('title', pattern);
    } else if (filters.searchBy === 'director') {
      query = query.ilike('director', pattern);
    } else {
      query = query.or(`title.ilike.${pattern},director.ilike.${pattern},tagline.ilike.${pattern}`);
    }
  }

  if (filters.language) {
    const langMatch = languages.find((l) => l.slug === filters.language || l.id === filters.language);
    if (langMatch) query = query.eq('language_id', langMatch.id);
  }

  if (filters.genre) {
    const genreMatch = genres.find((g) => g.slug === filters.genre || g.id === filters.genre);
    if (genreMatch) query = query.eq('genre_id', genreMatch.id);
  }

  if (filters.country) query = query.eq('country', filters.country);
  if (filters.state) query = query.eq('state', filters.state);
  if (filters.city) query = query.eq('city', filters.city);
  if (filters.year) query = query.eq('release_year', Number(filters.year));

  if (filters.duration === 'micro') query = query.lte('duration_seconds', 600);
  else if (filters.duration === 'short') query = query.gt('duration_seconds', 600).lte('duration_seconds', 1200);
  else if (filters.duration === 'mid') query = query.gt('duration_seconds', 1200).lte('duration_seconds', 1800);
  else if (filters.duration === 'extended') query = query.gt('duration_seconds', 1800);

  if (filters.sort === 'popular') {
    query = query.order('views_count', { ascending: false }).order('likes_count', { ascending: false });
  } else if (filters.sort === 'highest_rated') {
    query = query.order('avg_rating', { ascending: false }).order('ratings_count', { ascending: false });
  } else {
    query = query.order('published_at', { ascending: false, nullsFirst: false });
  }

  const { data, error } = await query.limit(60);
  if (error) throw new Error(error.message);
  return (data as FilmWithRelations[] | null) ?? [];
}

export async function fetchFilmById(id: string): Promise<FilmWithRelations | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from('films')
    .select(FILM_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as FilmWithRelations | null) ?? null;
}

export async function fetchSimilarFilms(film: FilmWithRelations): Promise<FilmWithRelations[]> {
  if (!isSupabaseConfigured) return [];
  const { data } = await supabase
    .from('films')
    .select(FILM_SELECT)
    .eq('status', 'approved')
    .neq('id', film.id)
    .or(`genre_id.eq.${film.genre_id},language_id.eq.${film.language_id}`)
    .order('views_count', { ascending: false })
    .limit(8);
  return (data as FilmWithRelations[] | null) ?? [];
}

export async function fetchFilmEngagementState(
  filmId: string,
  creatorId: string,
  userId?: string | null
): Promise<{ isLiked: boolean; isWatchlisted: boolean; isFollowing: boolean; resumeSeconds: number }> {
  if (!isSupabaseConfigured || !userId) {
    return { isLiked: false, isWatchlisted: false, isFollowing: false, resumeSeconds: 0 };
  }

  const [likeRes, wlRes, followRes, histRes] = await Promise.all([
    supabase.from('likes').select('id').eq('user_id', userId).eq('film_id', filmId).maybeSingle(),
    supabase.from('watchlists').select('id').eq('user_id', userId).eq('film_id', filmId).maybeSingle(),
    supabase.from('follows').select('id').eq('follower_id', userId).eq('creator_id', creatorId).maybeSingle(),
    supabase.from('watch_history').select('progress_seconds, is_completed').eq('user_id', userId).eq('film_id', filmId).maybeSingle(),
  ]);

  const hist = histRes.data as { progress_seconds: number; is_completed: boolean } | null;
  return {
    isLiked: Boolean(likeRes.data),
    isWatchlisted: Boolean(wlRes.data),
    isFollowing: Boolean(followRes.data),
    resumeSeconds: hist && !hist.is_completed ? hist.progress_seconds : 0,
  };
}

export async function toggleLike(filmId: string, userId: string, currentlyLiked: boolean): Promise<boolean> {
  ensureSupabaseConfigured();
  if (currentlyLiked) {
    const { error } = await supabase.from('likes').delete().eq('user_id', userId).eq('film_id', filmId);
    if (error) throw new Error(error.message);
    return false;
  }
  const { error } = await supabase.from('likes').insert({ user_id: userId, film_id: filmId });
  if (error) throw new Error(error.message);
  return true;
}

export async function toggleWatchlist(filmId: string, userId: string, currentlySaved: boolean): Promise<boolean> {
  ensureSupabaseConfigured();
  if (currentlySaved) {
    const { error } = await supabase.from('watchlists').delete().eq('user_id', userId).eq('film_id', filmId);
    if (error) throw new Error(error.message);
    return false;
  }
  const { error } = await supabase.from('watchlists').insert({ user_id: userId, film_id: filmId });
  if (error) throw new Error(error.message);
  return true;
}

export async function toggleFollow(creatorId: string, userId: string, currentlyFollowing: boolean): Promise<boolean> {
  ensureSupabaseConfigured();
  if (currentlyFollowing) {
    const { error } = await supabase.from('follows').delete().eq('follower_id', userId).eq('creator_id', creatorId);
    if (error) throw new Error(error.message);
    return false;
  }
  const { error } = await supabase.from('follows').insert({ follower_id: userId, creator_id: creatorId });
  if (error) throw new Error(error.message);
  return true;
}

export async function fetchComments(filmId: string): Promise<CommentItem[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('comments')
    .select('*')
    .eq('film_id', filmId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  const rows = (data as CommentItem[] | null) ?? [];
  if (rows.length === 0) return [];

  const userIds = Array.from(new Set(rows.map((r) => r.user_id)));
  const { data: authors } = await supabase
    .from('public_member_profiles')
    .select('*')
    .in('id', userIds);

  const authorMap = new Map(
    ((authors as Array<{ id: string; display_name: string; avatar_url: string | null; is_creator: boolean }> | null) ?? []).map(
      (a) => [a.id, a]
    )
  );

  return rows.map((r) => ({ ...r, author: authorMap.get(r.user_id) }));
}

export async function postComment(filmId: string, userId: string, body: string): Promise<void> {
  ensureSupabaseConfigured();
  const { error } = await supabase.from('comments').insert({ film_id: filmId, user_id: userId, body: body.trim() });
  if (error) throw new Error(error.message);
}

export async function deleteComment(commentId: string): Promise<void> {
  ensureSupabaseConfigured();
  const { error } = await supabase.from('comments').delete().eq('id', commentId);
  if (error) throw new Error(error.message);
}

export async function fetchReviews(filmId: string): Promise<ReviewItem[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('reviews')
    .select('*')
    .eq('film_id', filmId)
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw new Error(error.message);
  const rows = (data as ReviewItem[] | null) ?? [];
  if (rows.length === 0) return [];

  const userIds = Array.from(new Set(rows.map((r) => r.user_id)));
  const { data: authors } = await supabase
    .from('public_member_profiles')
    .select('*')
    .in('id', userIds);

  const authorMap = new Map(
    ((authors as Array<{ id: string; display_name: string; avatar_url: string | null; is_creator: boolean }> | null) ?? []).map(
      (a) => [a.id, a]
    )
  );

  return rows.map((r) => ({ ...r, author: authorMap.get(r.user_id) }));
}

export async function upsertReview(params: {
  filmId: string;
  userId: string;
  rating: number;
  headline: string;
  body: string;
}): Promise<void> {
  ensureSupabaseConfigured();
  const { error } = await supabase.from('reviews').upsert(
    {
      film_id: params.filmId,
      user_id: params.userId,
      rating: params.rating,
      headline: params.headline.trim() || null,
      body: params.body.trim() || null,
    },
    { onConflict: 'user_id,film_id' }
  );
  if (error) throw new Error(error.message);
}

export async function submitFilmReport(params: {
  filmId: string;
  reporterId: string;
  reason: 'copyright' | 'inappropriate' | 'misleading' | 'audio_video_issue' | 'spam' | 'other';
  details: string;
}): Promise<void> {
  ensureSupabaseConfigured();
  const { error } = await supabase.from('film_reports').insert({
    film_id: params.filmId,
    reporter_id: params.reporterId,
    reason: params.reason,
    details: params.details.trim() || null,
  });
  if (error) throw new Error(error.message);
}

export async function recordPlaybackView(params: {
  filmId: string;
  watchedSeconds: number;
  durationSeconds: number;
}): Promise<void> {
  if (!isSupabaseConfigured) return;
  const pct =
    params.durationSeconds > 0
      ? Math.min(100, Number(((params.watchedSeconds / params.durationSeconds) * 100).toFixed(2)))
      : 0;
  await supabase.rpc('record_film_view', {
    p_film_id: params.filmId,
    p_session_key: getPlaybackSessionKey(),
    p_watched_seconds: Math.round(params.watchedSeconds),
    p_completion_percent: pct,
    p_device_type: window.innerWidth < 768 ? 'mobile' : 'web',
  });
}

export async function saveWatchProgress(params: {
  userId: string;
  filmId: string;
  progressSeconds: number;
  durationSeconds: number;
}): Promise<void> {
  if (!isSupabaseConfigured) return;
  const safeDuration = Math.max(1, Math.round(params.durationSeconds));
  const safeProgress = Math.max(0, Math.min(Math.round(params.progressSeconds), safeDuration));
  const pct = Math.min(100, Number(((safeProgress / safeDuration) * 100).toFixed(2)));
  await supabase.from('watch_history').upsert(
    {
      user_id: params.userId,
      film_id: params.filmId,
      progress_seconds: safeProgress,
      duration_seconds: safeDuration,
      completion_percent: pct,
      is_completed: pct >= 92,
      last_watched_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,film_id' }
  );
}

export async function fetchViewerLibrary(userId: string): Promise<{
  watchlist: WatchlistItem[];
  history: WatchHistoryItem[];
  likedFilms: FilmWithRelations[];
  followedCreators: CreatorProfile[];
  notifications: NotificationItem[];
}> {
  if (!isSupabaseConfigured) {
    return { watchlist: [], history: [], likedFilms: [], followedCreators: [], notifications: [] };
  }

  const [wlRes, histRes, likesRes, followsRes, notifRes] = await Promise.all([
    supabase
      .from('watchlists')
      .select(`*, film:films(${FILM_SELECT})`)
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('watch_history')
      .select(`*, film:films(${FILM_SELECT})`)
      .eq('user_id', userId)
      .order('last_watched_at', { ascending: false }),
    supabase
      .from('likes')
      .select(`film:films(${FILM_SELECT})`)
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('follows')
      .select('creator:creator_profiles(*)')
      .eq('follower_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .eq('audience', 'viewer')
      .order('created_at', { ascending: false })
      .limit(40),
  ]);

  const likedFilms = ((likesRes.data as Array<{ film: FilmWithRelations | null }> | null) ?? [])
    .map((r) => r.film)
    .filter((f): f is FilmWithRelations => Boolean(f));

  const followedCreators = ((followsRes.data as Array<{ creator: CreatorProfile | null }> | null) ?? [])
    .map((r) => r.creator)
    .filter((c): c is CreatorProfile => Boolean(c));

  return {
    watchlist: ((wlRes.data as WatchlistItem[] | null) ?? []).filter((x) => Boolean(x.film)),
    history: ((histRes.data as WatchHistoryItem[] | null) ?? []).filter((x) => Boolean(x.film)),
    likedFilms,
    followedCreators,
    notifications: (notifRes.data as NotificationItem[] | null) ?? [],
  };
}

export async function markNotificationRead(id: string): Promise<void> {
  ensureSupabaseConfigured();
  await supabase.from('notifications').update({ is_read: true }).eq('id', id);
}

export async function fetchPublicFilmmakerBySlug(slug: string): Promise<{
  creator: CreatorProfile | null;
  films: FilmWithRelations[];
}> {
  if (!isSupabaseConfigured) return { creator: null, films: [] };
  const { data: creator } = await supabase
    .from('creator_profiles')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();

  if (!creator) return { creator: null, films: [] };

  const { data: films } = await supabase
    .from('films')
    .select(FILM_SELECT)
    .eq('creator_id', creator.id)
    .eq('status', 'approved')
    .order('published_at', { ascending: false, nullsFirst: false });

  return {
    creator: creator as CreatorProfile,
    films: (films as FilmWithRelations[] | null) ?? [],
  };
}
