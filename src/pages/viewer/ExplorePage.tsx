import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, SlidersHorizontal, RotateCcw, Compass } from 'lucide-react';
import {
  fetchFilterOptions,
  fetchReferenceTaxonomies,
  searchAndFilterFilms,
} from '../../services/catalogService';
import type { ExploreFilters, FilmWithRelations, Genre, Language } from '../../types/database';
import { FilmCard } from '../../components/FilmCard';
import { EmptyState } from '../../components/EmptyState';
import { PosterCardSkeleton } from '../../components/Skeletons';
import { PageTransition, StaggerGrid, StaggerItem } from '../../components/MotionPrimitives';
import { SeoHead } from '../../components/SeoHead';
import { getErrorMessage } from '../../lib/format';
import { useAuth } from '../../contexts/AuthContext';

export function ExplorePage() {
  const { isConfigured } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [languages, setLanguages] = useState<Language[]>([]);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [options, setOptions] = useState<{
    countries: string[];
    states: string[];
    cities: string[];
    years: number[];
  }>({ countries: [], states: [], cities: [], years: [] });
  const [films, setFilms] = useState<FilmWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(true);

  const filters: ExploreFilters = useMemo(
    () => ({
      query: searchParams.get('q') ?? '',
      searchBy: (searchParams.get('by') as ExploreFilters['searchBy']) || 'all',
      language: searchParams.get('language') ?? '',
      genre: searchParams.get('genre') ?? '',
      country: searchParams.get('country') ?? '',
      state: searchParams.get('state') ?? '',
      city: searchParams.get('city') ?? '',
      duration: (searchParams.get('duration') as ExploreFilters['duration']) || 'all',
      year: searchParams.get('year') ?? '',
      sort: (searchParams.get('sort') as ExploreFilters['sort']) || 'latest',
    }),
    [searchParams]
  );

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all' || (key === 'sort' && value === 'latest')) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => {
    setSearchParams({}, { replace: true });
  };

  useEffect(() => {
    Promise.all([fetchReferenceTaxonomies(), fetchFilterOptions()])
      .then(([tax, opts]) => {
        setLanguages(tax.languages);
        setGenres(tax.genres);
        setOptions(opts);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      searchAndFilterFilms(filters, languages, genres)
        .then((res) => {
          if (active) setFilms(res);
        })
        .catch((err) => {
          if (active) setError(getErrorMessage(err));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 150);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [filters, languages, genres]);

  const activeFilterCount = [
    filters.language,
    filters.genre,
    filters.country,
    filters.state,
    filters.city,
    filters.year,
    filters.duration !== 'all' ? filters.duration : '',
  ].filter(Boolean).length;

  return (
    <PageTransition>
      <SeoHead
        title="Explore Short Films — CINEVERSE"
        description="Browse and filter curated independent short films by language, genre, country, duration, and release year on CINEVERSE."
        path="/explore"
      />
      {/* Warm Ivory Header & Discovery Band */}
      <section className="border-b border-[#DED3C6] bg-[#EDE4D8]">
        <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-10 lg:py-16">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.22em] text-[#873B45]">
            Catalog Discovery
          </p>
          <div className="mt-2.5 flex flex-wrap items-end justify-between gap-4">
            <h1 className="font-serif text-[40px] font-medium leading-[1.04] tracking-tight text-[#25211E] sm:text-[48px] lg:text-[54px]">
              Explore Short Films
            </h1>
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#766D65]">
              {loading ? 'Loading...' : `${films.length} ${films.length === 1 ? 'Film' : 'Films'} Found`}
            </p>
          </div>

        {/* Search & Primary Controls */}
        <div className="mt-7 flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#766D65]" />
            <input
              type="text"
              value={filters.query}
              onChange={(e) => updateFilter('q', e.target.value)}
              placeholder="Search by film title or director..."
              className="cine-input pl-10"
            />
          </div>

          <select
            value={filters.searchBy}
            onChange={(e) => updateFilter('by', e.target.value)}
            aria-label="Search scope"
            className="cine-input md:w-44"
          >
            <option value="all">Title &amp; Director</option>
            <option value="title">Title Only</option>
            <option value="director">Director Only</option>
          </select>

          <select
            value={filters.sort}
            onChange={(e) => updateFilter('sort', e.target.value)}
            aria-label="Sort films"
            className="cine-input md:w-48"
          >
            <option value="latest">Sort: Latest</option>
            <option value="popular">Sort: Most Popular</option>
            <option value="highest_rated">Sort: Highest Rated</option>
          </select>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            className={`inline-flex items-center justify-center gap-2 rounded-sm border px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
              filtersOpen
                ? 'border-[#25211E] bg-[#25211E] text-[#FFFCF7]'
                : 'border-[#CBBCAE] bg-[#FFFCF7] text-[#25211E] hover:border-[#873B45] hover:text-[#873B45]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#873B45] px-1.5 font-mono text-[10px] text-[#FFFCF7]">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Quick Genre Pills */}
        {genres.length > 0 && (
          <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => updateFilter('genre', '')}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                !filters.genre
                  ? 'bg-[#873B45] text-[#FFFCF7]'
                  : 'border border-[#DED3C6] bg-[#FFFCF7] text-[#5C534B] hover:border-[#873B45] hover:text-[#873B45]'
              }`}
            >
              All Genres
            </button>
            {genres.slice(0, 10).map((g) => {
              const active = filters.genre === g.slug;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => updateFilter('genre', active ? '' : g.slug)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#873B45] text-[#FFFCF7]'
                      : 'border border-[#DED3C6] bg-[#FFFCF7] text-[#5C534B] hover:border-[#873B45] hover:text-[#873B45]'
                  }`}
                >
                  {g.name}
                </button>
              );
            })}
          </div>
        )}

        {/* Multi-Filter Bar */}
        {filtersOpen && (
          <div className="cv-card mt-4 grid gap-3.5 p-5 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7">
            <div>
              <label className="cine-label">Language</label>
              <select
                value={filters.language}
                onChange={(e) => updateFilter('language', e.target.value)}
                className="cine-input"
              >
                <option value="">All Languages</option>
                {languages.map((lang) => (
                  <option key={lang.id} value={lang.slug}>
                    {lang.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="cine-label">Genre</label>
              <select
                value={filters.genre}
                onChange={(e) => updateFilter('genre', e.target.value)}
                className="cine-input"
              >
                <option value="">All Genres</option>
                {genres.map((g) => (
                  <option key={g.id} value={g.slug}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="cine-label">Country</label>
              <select
                value={filters.country}
                onChange={(e) => updateFilter('country', e.target.value)}
                className="cine-input"
              >
                <option value="">All Countries</option>
                {options.countries.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="cine-label">State</label>
              <select
                value={filters.state}
                onChange={(e) => updateFilter('state', e.target.value)}
                className="cine-input"
              >
                <option value="">All States</option>
                {options.states.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="cine-label">City</label>
              <select
                value={filters.city}
                onChange={(e) => updateFilter('city', e.target.value)}
                className="cine-input"
              >
                <option value="">All Cities</option>
                {options.cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="cine-label">Duration</label>
              <select
                value={filters.duration}
                onChange={(e) => updateFilter('duration', e.target.value)}
                className="cine-input"
              >
                <option value="all">Any Length</option>
                <option value="micro">Under 10 min</option>
                <option value="short">10 – 20 min</option>
                <option value="mid">20 – 30 min</option>
                <option value="extended">Over 30 min</option>
              </select>
            </div>

            <div>
              <label className="cine-label">Release Year</label>
              <select
                value={filters.year}
                onChange={(e) => updateFilter('year', e.target.value)}
                className="cine-input"
              >
                <option value="">All Years</option>
                {options.years.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            {activeFilterCount > 0 || filters.query ? (
              <div className="flex items-end sm:col-span-2 md:col-span-4 lg:col-span-7">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#873B45] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset All Filters</span>
                </button>
              </div>
            ) : null}
          </div>
        )}
        </div>
      </section>

      {/* Warm Ivory Catalog Grid Band */}
      <section className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-10 lg:py-16">
        {error && (
          <div className="mb-8 rounded-md border border-[#DFBDC2] bg-[#F2E4E6] px-5 py-3.5 text-[15px] text-[#8C2F39]">
            {error}
          </div>
        )}

        {/* Results Grid */}
        <div>
          {loading ? (
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {Array.from({ length: 10 }).map((_, i) => (
                <PosterCardSkeleton key={i} fluid />
              ))}
            </div>
          ) : films.length === 0 ? (
            <EmptyState
              icon={<Compass className="h-6 w-6" />}
              eyebrow={isConfigured ? 'No Matches' : 'Database Disconnected'}
              title={
                isConfigured
                  ? 'No short films match these filters'
                  : 'Connect Supabase to browse the live catalog'
              }
              description={
                isConfigured
                  ? 'Try clearing a filter or broadening your search query. Only approved films appear in Explore.'
                  : 'Once your Supabase project and migrations are configured, every approved short film uploaded by creators is searchable here.'
              }
              action={
                <>
                  {(activeFilterCount > 0 || filters.query) && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="rounded-md border border-[#CBBCAE] bg-[#FFFCF7] px-6 py-3 text-sm font-semibold text-[#25211E] hover:border-[#25211E]"
                    >
                      Clear Filters
                    </button>
                  )}
                  <Link
                    to="/creator"
                    className="rounded-md bg-[#873B45] px-6 py-3 text-sm font-semibold text-[#FFFCF7] hover:bg-[#6E2E37]"
                  >
                    Submit a Film
                  </Link>
                </>
              }
            />
          ) : (
            <StaggerGrid className="grid grid-cols-2 gap-x-6 gap-y-12 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {films.map((film) => (
                <StaggerItem key={film.id}>
                  <FilmCard film={film} fluid />
                </StaggerItem>
              ))}
            </StaggerGrid>
          )}
        </div>
      </section>
    </PageTransition>
  );
}
