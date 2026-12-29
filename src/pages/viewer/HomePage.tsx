import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Play,
  Compass,
  Plus,
  Check,
  Clapperboard,
  Award,
  MapPin,
  Users,
  ArrowUpRight,
} from 'lucide-react';
import { fetchHomeCatalog, toggleWatchlist, type HomeCatalogData } from '../../services/catalogService';
import { FilmRow } from '../../components/FilmRow';
import { FilmCard } from '../../components/FilmCard';
import { FilmRowSkeleton, HeroSkeleton } from '../../components/Skeletons';
import { SetupBanner } from '../../components/SetupBanner';
import { CINEMA_EASE, RevealSection } from '../../components/MotionPrimitives';
import { SeoHead } from '../../components/SeoHead';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatCompactNumber, formatDurationShort, getErrorMessage } from '../../lib/format';
import { supabase } from '../../lib/supabase';

const LANGUAGE_TABS = [
  { slug: 'tamil', label: 'Tamil' },
  { slug: 'telugu', label: 'Telugu' },
  { slug: 'malayalam', label: 'Malayalam' },
  { slug: 'hindi', label: 'Hindi' },
] as const;

const GENRE_TABS = [
  { slug: 'thriller', label: 'Thriller' },
  { slug: 'horror', label: 'Horror' },
  { slug: 'romance', label: 'Romance' },
  { slug: 'comedy', label: 'Comedy' },
] as const;

export function HomePage() {
  const { user, isConfigured } = useAuth();
  const { success, error: showError } = useToast();
  const [data, setData] = useState<HomeCatalogData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [heroSaved, setHeroSaved] = useState(false);
  const [activeLang, setActiveLang] = useState<string>('tamil');
  const [activeGenre, setActiveGenre] = useState<string>('thriller');

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchHomeCatalog()
      .then((res) => {
        if (!active) return;
        setData(res);
        const firstPopulatedLang = LANGUAGE_TABS.find((t) => (res.byLanguage[t.slug]?.length ?? 0) > 0);
        if (firstPopulatedLang) setActiveLang(firstPopulatedLang.slug);
        const firstPopulatedGenre = GENRE_TABS.find((t) => (res.byGenre[t.slug]?.length ?? 0) > 0);
        if (firstPopulatedGenre) setActiveGenre(firstPopulatedGenre.slug);
      })
      .catch((err) => {
        if (active) setLoadError(getErrorMessage(err, 'Failed to load Cineverse catalog.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const heroId = data?.heroFilm?.id;
    if (!heroId || !user || !isConfigured) {
      setHeroSaved(false);
      return;
    }
    supabase
      .from('watchlists')
      .select('id')
      .eq('user_id', user.id)
      .eq('film_id', heroId)
      .maybeSingle()
      .then(({ data: row }) => setHeroSaved(Boolean(row)));
  }, [data?.heroFilm?.id, user, isConfigured]);

  const handleToggleHeroWatchlist = async () => {
    if (!data?.heroFilm) return;
    if (!user) {
      showError('Sign in to save films to your Watchlist.');
      return;
    }
    try {
      const saved = await toggleWatchlist(data.heroFilm.id, user.id, heroSaved);
      setHeroSaved(saved);
      success(saved ? 'Added to your Watchlist.' : 'Removed from Watchlist.');
    } catch (err) {
      showError(getErrorMessage(err));
    }
  };

  if (loading) {
    return (
      <div>
        <HeroSkeleton />
        <div className="bg-[#EDE4D8]">
          <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
            <FilmRowSkeleton titleWidth="w-60" />
          </div>
        </div>
        <div className="bg-[#F5F0E8]">
          <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
            <FilmRowSkeleton titleWidth="w-52" />
          </div>
        </div>
      </div>
    );
  }

  const heroFilm = data?.heroFilm ?? null;
  const editorsPicks = (data?.awardWinning?.length ? data.awardWinning : data?.mostWatched) ?? [];
  const languageFilms = data?.byLanguage[activeLang] ?? [];
  const genreFilms = data?.byGenre[activeGenre] ?? [];

  // Short Films Worth Watching: unique curated blend from DB catalog
  const worthSource = [...(genreFilms.length ? genreFilms : []), ...(data?.recentlyReleased ?? []), ...(data?.awardWinning ?? [])];
  const seenIds = new Set<string>();
  const worthWatching = worthSource
    .filter((f) => {
      if (seenIds.has(f.id)) return false;
      seenIds.add(f.id);
      return true;
    })
    .slice(0, 10);

  return (
    <div>
      <SeoHead
        title="CINEVERSE — Independent Short Film Streaming | Every Story Deserves a Screen"
        description="CINEVERSE is a curated independent short-film streaming platform connecting filmmakers and audiences worldwide. Watch Tamil, Telugu, Malayalam, Hindi, and international short cinema."
        path="/"
      />
      {/* ================================================================= */}
      {/* BAND 1 — WARM IVORY (#F5F0E8) : Editorial Cinematic Hero          */}
      {/* ================================================================= */}
      {heroFilm ? (
        <section className="border-b border-[#DED3C6] bg-[#F5F0E8]">
          <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-14 sm:px-8 lg:grid-cols-12 lg:items-center lg:gap-16 lg:px-10 lg:py-22">
            {/* Editorial Copy Column */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.62, ease: CINEMA_EASE }}
              className="lg:col-span-5"
            >
              <div className="mb-6 flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2E4E6] px-3.5 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#873B45]">
                  <Award className="h-3.5 w-3.5" />
                  {heroFilm.is_award_winning ? 'Festival Selection' : 'Featured Premiere'}
                </span>
                <span className="font-mono text-xs uppercase tracking-[0.1em] text-[#766D65]">
                  {[
                    heroFilm.genre?.name,
                    heroFilm.language?.name,
                    formatDurationShort(heroFilm.duration_seconds),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>

              <h1 className="break-words font-serif text-[36px] font-medium leading-[1.04] tracking-tight text-[#25211E] sm:text-[56px] lg:text-[68px] xl:text-[74px]">
                {heroFilm.title}
              </h1>

              <p className="mt-5 text-[16px] text-[#766D65]">
                Directed by{' '}
                <span className="font-semibold text-[#25211E]">{heroFilm.director}</span>
                {heroFilm.city || heroFilm.country
                  ? ` · ${[heroFilm.city, heroFilm.country].filter(Boolean).join(', ')}`
                  : ''}
                {` · ${heroFilm.release_year}`}
              </p>

              <p className="mt-5 line-clamp-3 max-w-xl text-[17px] leading-[1.7] text-[#5C534B] sm:text-[18px]">
                {heroFilm.tagline || heroFilm.description}
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <Link
                  to={`/watch/${heroFilm.id}`}
                  className="inline-flex items-center gap-2.5 rounded-md bg-[#873B45] px-7 py-4 text-[14px] font-semibold tracking-[0.04em] text-[#FFFCF7] shadow-sm transition-colors hover:bg-[#6E2E37]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Watch Film</span>
                </Link>
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-2 rounded-md border border-[#CBBCAE] bg-[#FFFCF7] px-6 py-4 text-[14px] font-semibold tracking-[0.04em] text-[#25211E] transition-colors hover:border-[#873B45] hover:text-[#873B45]"
                >
                  <Compass className="h-4 w-4" />
                  <span>Discover Films</span>
                </Link>
                <button
                  type="button"
                  onClick={handleToggleHeroWatchlist}
                  aria-label={heroSaved ? 'Remove from Watchlist' : 'Add to Watchlist'}
                  className={`inline-flex items-center gap-2 rounded-md border px-4 py-4 text-[14px] font-medium transition-colors ${
                    heroSaved
                      ? 'border-[#873B45]/45 bg-[#F2E4E6] text-[#873B45]'
                      : 'border-[#DED3C6] bg-transparent text-[#5C534B] hover:border-[#873B45] hover:text-[#873B45]'
                  }`}
                >
                  {heroSaved ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  <span className="hidden sm:inline">{heroSaved ? 'Saved' : 'Watchlist'}</span>
                </button>
              </div>
            </motion.div>

            {/* Large Framed Cinema Photography Column */}
            <motion.div
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.72, delay: 0.1, ease: CINEMA_EASE }}
              className="lg:col-span-7"
            >
              <Link
                to={`/watch/${heroFilm.id}`}
                className="group relative block aspect-[16/10] w-full overflow-hidden rounded-[10px] border border-[#D5C8B9] bg-[#EDE4D8] shadow-[0_28px_68px_-26px_rgba(37,33,30,0.34)]"
              >
                <img
                  src={heroFilm.thumbnail_url || heroFilm.poster_url || '/posters/hero-monsoon-line.jpg'}
                  alt={heroFilm.title}
                  fetchPriority="high"
                  decoding="async"
                  className="h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#25211E]/55 via-transparent to-transparent opacity-75 transition-opacity duration-300 group-hover:opacity-95" />
                <div className="absolute bottom-6 left-6 right-6 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#FFFCF7]/90">
                      Now Screening · {heroFilm.resolution_label || 'HD'}
                    </p>
                  </div>
                  <span className="flex h-15 w-15 items-center justify-center rounded-full bg-[#873B45] text-[#FFFCF7] shadow-xl transition-transform duration-300 group-hover:scale-105">
                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                  </span>
                </div>
              </Link>
            </motion.div>
          </div>
        </section>
      ) : (
        <section className="border-b border-[#DED3C6] bg-[#F5F0E8]">
          <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-16 sm:px-8 lg:grid-cols-12 lg:items-center lg:gap-16 lg:px-10 lg:py-24">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.62, ease: CINEMA_EASE }}
              className="lg:col-span-5"
            >
              <p className="mb-5 font-mono text-xs font-medium uppercase tracking-[0.22em] text-[#873B45]">
                Independent Short Cinema
              </p>
              <h1 className="break-words font-serif text-[36px] font-medium leading-[1.04] tracking-tight text-[#25211E] sm:text-[56px] lg:text-[68px] xl:text-[74px]">
                Every Story Deserves a Screen.
              </h1>
              <p className="mt-6 max-w-lg text-[17px] leading-[1.7] text-[#5C534B] sm:text-[18px]">
                Cineverse curates bold regional and international short films from independent voices.{' '}
                {isConfigured
                  ? 'Approved premieres appear here automatically as soon as filmmakers publish.'
                  : 'Connect Supabase in .env.local to stream live curated shorts and open submissions.'}
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-2 rounded-md bg-[#873B45] px-7 py-4 text-[14px] font-semibold text-[#FFFCF7] transition-colors hover:bg-[#6E2E37]"
                >
                  <span>Discover Films</span>
                </Link>
                <Link
                  to="/creator"
                  className="inline-flex items-center gap-2 rounded-md border border-[#CBBCAE] bg-[#FFFCF7] px-6 py-4 text-[14px] font-semibold text-[#25211E] transition-colors hover:border-[#873B45] hover:text-[#873B45]"
                >
                  <Clapperboard className="h-4 w-4" />
                  <span>For Creators</span>
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.72, delay: 0.1, ease: CINEMA_EASE }}
              className="lg:col-span-7"
            >
              <div className="aspect-[16/10] overflow-hidden rounded-[10px] border border-[#D5C8B9] bg-[#EDE4D8] shadow-[0_28px_68px_-26px_rgba(37,33,30,0.3)]">
                <img
                  src="/posters/hero-monsoon-line.jpg"
                  alt="Atmospheric coastal railway station at monsoon dusk"
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </motion.div>
          </div>
        </section>
      )}

      {/* Setup Banner & Database Errors */}
      {(!isConfigured || loadError) && (
        <div className="bg-[#F5F0E8] px-5 pt-6 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-[1440px]">
            <SetupBanner compact />
            {loadError && (
              <div className="mt-4 rounded-md border border-[#DFBDC2] bg-[#F4E4E6] px-5 py-3.5 text-sm text-[#8C2F39]">
                {loadError}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* BAND 2 — SOFT BEIGE (#EDE4D8) : Trending Films                    */}
      {/* ================================================================= */}
      <section className="border-b border-[#DED3C6] bg-[#EDE4D8] py-16 lg:py-22">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
          <FilmRow
            eyebrow="01 · Curated Pulse"
            title="Trending Films"
            subtitle="Short cinema capturing audiences across Cineverse this week."
            viewAllTo="/trending"
            films={data?.trending ?? []}
          />
        </div>
      </section>

      {/* ================================================================= */}
      {/* BAND 3 — WARM IVORY (#F5F0E8) : New Releases                      */}
      {/* ================================================================= */}
      <section className="border-b border-[#DED3C6] bg-[#F5F0E8] py-16 lg:py-22">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
          <FilmRow
            eyebrow="02 · Fresh Premieres"
            title="New Releases"
            subtitle="The latest approved short films straight from independent directors."
            viewAllTo="/latest"
            films={data?.recentlyReleased ?? []}
          />
        </div>
      </section>

      {/* ================================================================= */}
      {/* BAND 4 — SOFT BEIGE (#EDE4D8) : Editor's Picks                    */}
      {/* ================================================================= */}
      <section className="border-b border-[#DED3C6] bg-[#EDE4D8] py-16 lg:py-22">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
          <FilmRow
            eyebrow="03 · Festival Laurels & Staff Selections"
            title="Editor's Picks"
            subtitle="Distinctive storytelling chosen for craft, restraint, and voice."
            viewAllTo="/explore?sort=highest_rated"
            films={editorsPicks}
            emptyMessage="Editor-curated and award-winning selections will appear here once approved."
          />
        </div>
      </section>

      {/* ================================================================= */}
      {/* BAND 5 — WARM IVORY (#F5F0E8) : Regional Stories                  */}
      {/* ================================================================= */}
      <section className="border-b border-[#DED3C6] bg-[#F5F0E8] py-16 lg:py-22">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
          <RevealSection>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-5 border-b border-[#DED3C6] pb-5">
              <div>
                <p className="mb-2 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#873B45]">
                  04 · Voices Across Languages
                </p>
                <h2 className="font-serif text-[32px] font-medium leading-[1.08] tracking-tight text-[#25211E] sm:text-[38px] lg:text-[42px]">
                  Regional Stories
                </h2>
                <p className="mt-2 max-w-xl text-[16px] text-[#766D65]">
                  Explore rooted regional cinema spanning South Asia and beyond.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {LANGUAGE_TABS.map((lang) => {
                  const isActive = activeLang === lang.slug;
                  const count = data?.byLanguage[lang.slug]?.length ?? 0;
                  return (
                    <button
                      key={lang.slug}
                      type="button"
                      onClick={() => setActiveLang(lang.slug)}
                      className={`rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${
                        isActive
                          ? 'bg-[#873B45] text-[#FFFCF7] shadow-xs'
                          : 'border border-[#CBBCAE] bg-[#FFFCF7] text-[#5C534B] hover:border-[#873B45] hover:text-[#873B45]'
                      }`}
                    >
                      <span>{lang.label}</span>
                      {count > 0 && (
                        <span
                          className={`ml-2 font-mono text-xs ${isActive ? 'text-[#FFFCF7]/80' : 'text-[#766D65]'}`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {languageFilms.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-dashed border-[#CBBCAE] bg-[#FFFCF7]/75 px-6 py-9 text-[15px] text-[#766D65]">
                <span>
                  No approved {LANGUAGE_TABS.find((t) => t.slug === activeLang)?.label} short films published yet.
                </span>
                <Link
                  to={`/explore?language=${activeLang}`}
                  className="font-semibold text-[#873B45] hover:underline"
                >
                  Explore language →
                </Link>
              </div>
            ) : (
              <div className="no-scrollbar flex gap-6 overflow-x-auto pb-4 scroll-smooth">
                {languageFilms.map((film) => (
                  <FilmCard key={film.id} film={film} />
                ))}
              </div>
            )}
          </RevealSection>
        </div>
      </section>

      {/* ================================================================= */}
      {/* BAND 6 — SOFT BEIGE (#EDE4D8) : Short Films Worth Watching        */}
      {/* ================================================================= */}
      <section className="border-b border-[#DED3C6] bg-[#EDE4D8] py-16 lg:py-22">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
          <RevealSection>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-5 border-b border-[#DED3C6] pb-5">
              <div>
                <p className="mb-2 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#873B45]">
                  05 · Curated by Genre &amp; Mood
                </p>
                <h2 className="font-serif text-[32px] font-medium leading-[1.08] tracking-tight text-[#25211E] sm:text-[38px] lg:text-[42px]">
                  Short Films Worth Watching
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {GENRE_TABS.map((genre) => {
                  const isActive = activeGenre === genre.slug;
                  const count = data?.byGenre[genre.slug]?.length ?? 0;
                  return (
                    <button
                      key={genre.slug}
                      type="button"
                      onClick={() => setActiveGenre(genre.slug)}
                      className={`rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${
                        isActive
                          ? 'bg-[#25211E] text-[#FFFCF7]'
                          : 'border border-[#CBBCAE] bg-[#FFFCF7] text-[#5C534B] hover:border-[#873B45] hover:text-[#873B45]'
                      }`}
                    >
                      <span>{genre.label}</span>
                      {count > 0 && (
                        <span
                          className={`ml-2 font-mono text-xs ${isActive ? 'text-[#FFFCF7]/75' : 'text-[#766D65]'}`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {worthWatching.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-dashed border-[#CBBCAE] bg-[#FFFCF7]/75 px-6 py-9 text-[15px] text-[#766D65]">
                <span>Approved films curated across genres will appear here as filmmakers publish.</span>
                <Link to="/explore" className="font-semibold text-[#873B45] hover:underline">
                  Browse catalog →
                </Link>
              </div>
            ) : (
              <div className="no-scrollbar flex gap-6 overflow-x-auto pb-4 scroll-smooth">
                {worthWatching.map((film) => (
                  <FilmCard key={film.id} film={film} />
                ))}
              </div>
            )}
          </RevealSection>
        </div>
      </section>

      {/* ================================================================= */}
      {/* BAND 7 — WARM IVORY (#F5F0E8) : Independent Filmmakers            */}
      {/* ================================================================= */}
      <section className="border-b border-[#DED3C6] bg-[#F5F0E8] py-16 lg:py-22">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
          <RevealSection>
            <div className="mb-9 flex flex-wrap items-end justify-between gap-4 border-b border-[#DED3C6] pb-5">
              <div>
                <p className="mb-2 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#873B45]">
                  06 · Voices Behind the Lens
                </p>
                <h2 className="font-serif text-[32px] font-medium leading-[1.08] tracking-tight text-[#25211E] sm:text-[38px] lg:text-[42px]">
                  Discover Independent Filmmakers
                </h2>
              </div>
              <Link
                to="/creator"
                className="cv-nav-link inline-flex items-center gap-1 text-[15px] font-medium text-[#873B45]"
              >
                <span>Join as Creator</span>
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>

            {(data?.filmmakers ?? []).length === 0 ? (
              <div className="cv-card flex flex-col items-start justify-between gap-5 p-8 sm:flex-row sm:items-center">
                <div>
                  <p className="font-serif text-2xl font-medium text-[#25211E]">Independent filmmaker roster</p>
                  <p className="mt-1.5 text-[16px] text-[#766D65]">
                    Registered creators and their filmographies appear here automatically from the database.
                  </p>
                </div>
                <Link
                  to="/creator/register"
                  className="inline-flex items-center gap-2 rounded-md bg-[#873B45] px-6 py-3 text-[14px] font-semibold text-[#FFFCF7] hover:bg-[#6E2E37]"
                >
                  <Clapperboard className="h-4 w-4" />
                  <span>Create Filmmaker Profile</span>
                </Link>
              </div>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {data!.filmmakers.map((creator) => (
                  <Link
                    key={creator.id}
                    to={`/filmmakers/${creator.slug}`}
                    className="cv-card cv-card-hover group flex flex-col p-6"
                  >
                    <div className="flex items-center gap-4">
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border border-[#DED3C6] bg-[#EDE4D8]">
                        {creator.avatar_url ? (
                          <img
                            src={creator.avatar_url}
                            alt={creator.display_name}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center font-serif text-2xl font-medium text-[#873B45]">
                            {creator.display_name.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-serif text-2xl font-medium text-[#25211E] transition-colors group-hover:text-[#873B45]">
                          {creator.display_name}
                        </h3>
                        {(creator.city || creator.country) && (
                          <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-[#766D65]">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#BD8068]" />
                            <span>{[creator.city, creator.country].filter(Boolean).join(', ')}</span>
                          </p>
                        )}
                      </div>
                    </div>
                    <p className="mt-4 line-clamp-2 flex-1 text-[15px] leading-relaxed text-[#5C534B]">
                      {creator.bio || 'Independent filmmaker on Cineverse.'}
                    </p>
                    <div className="mt-5 flex items-center justify-between border-t border-[#DED3C6] pt-3.5 font-mono text-xs uppercase tracking-[0.1em] text-[#766D65]">
                      <span>
                        {creator.films_count} {creator.films_count === 1 ? 'Film' : 'Films'}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-[#BD8068]" />
                        {formatCompactNumber(creator.followers_count)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </RevealSection>
        </div>
      </section>

      {/* ================================================================= */}
      {/* BAND 8 — SOFT BEIGE (#EDE4D8) : Editorial Invite to Creators      */}
      {/* ================================================================= */}
      <section className="bg-[#EDE4D8] py-20 lg:py-26">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
          <RevealSection>
            <div className="grid overflow-hidden rounded-[10px] border border-[#D5C8B9] bg-[#FFFCF7] shadow-[0_22px_54px_-26px_rgba(37,33,30,0.2)] lg:grid-cols-12">
              <div className="relative min-h-[300px] lg:col-span-6">
                <img
                  src="/posters/creator-studio-hero.jpg"
                  alt="Cinema camera inside studio"
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-col justify-center p-9 sm:p-12 lg:col-span-6 lg:p-16">
                <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
                  Cineverse For Creators
                </p>
                <h2 className="mt-4 font-serif text-[34px] font-medium leading-[1.12] text-[#25211E] sm:text-[42px]">
                  Your film belongs in a real screening room, not lost in a feed.
                </h2>
                <p className="mt-5 max-w-lg text-[17px] leading-[1.7] text-[#5C534B]">
                  Upload in adaptive HD &amp; 4K streaming, manage subtitles and credits, measure real audience retention, and share your work from one dedicated filmmaker studio.
                </p>
                <div className="mt-9 flex flex-wrap gap-3.5">
                  <Link
                    to="/creator"
                    className="inline-flex items-center gap-2 rounded-md bg-[#873B45] px-7 py-3.5 text-[14px] font-semibold text-[#FFFCF7] transition-colors hover:bg-[#6E2E37]"
                  >
                    <Clapperboard className="h-4 w-4" />
                    <span>Open Creator Studio</span>
                  </Link>
                  <Link
                    to="/creator/register"
                    className="rounded-md border border-[#CBBCAE] bg-[#F5F0E8] px-6 py-3.5 text-[14px] font-semibold text-[#25211E] transition-colors hover:border-[#873B45] hover:text-[#873B45]"
                  >
                    Join as Creator
                  </Link>
                </div>
              </div>
            </div>
          </RevealSection>
        </div>
      </section>
    </div>
  );
}
