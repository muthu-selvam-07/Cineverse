import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, Sparkles, ArrowUpRight } from 'lucide-react';
import { fetchCollectionFilms } from '../../services/catalogService';
import type { FilmWithRelations } from '../../types/database';
import { FilmCard } from '../../components/FilmCard';
import { EmptyState } from '../../components/EmptyState';
import { PosterCardSkeleton } from '../../components/Skeletons';
import { PageTransition, StaggerGrid, StaggerItem } from '../../components/MotionPrimitives';
import { SeoHead } from '../../components/SeoHead';
import { getErrorMessage } from '../../lib/format';
import { useAuth } from '../../contexts/AuthContext';

export function CollectionPage({ mode }: { mode: 'trending' | 'latest' }) {
  const { isConfigured } = useAuth();
  const [films, setFilms] = useState<FilmWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchCollectionFilms(mode)
      .then((res) => {
        if (active) setFilms(res);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode]);

  const isTrending = mode === 'trending';

  return (
    <PageTransition>
      <SeoHead
        title={isTrending ? 'Trending Short Films — CINEVERSE' : 'New Releases — CINEVERSE'}
        description={
          isTrending
            ? 'Watch the most watched and highest-rated independent short films trending on CINEVERSE.'
            : 'Discover the newest approved independent short films released on CINEVERSE.'
        }
        path={isTrending ? '/trending' : '/latest'}
      />
      <section className="border-b border-[#DED3C6] bg-[#EDE4D8]">
        <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-10 lg:py-16">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.22em] text-[#873B45]">
            {isTrending ? 'Audience Momentum' : 'New Releases'}
          </p>
          <div className="mt-2.5 flex flex-wrap items-end justify-between gap-4">
            <h1 className="font-serif text-[40px] font-medium leading-[1.04] tracking-tight text-[#25211E] sm:text-[48px] lg:text-[54px]">
              {isTrending ? 'Trending Films' : 'New Releases'}
            </h1>
            <Link
              to="/explore"
              className="cv-nav-link inline-flex items-center gap-1 text-[15px] font-medium text-[#5C534B] hover:text-[#873B45]"
            >
              <span>Advanced Filters</span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-[#5C534B]">
            {isTrending
              ? 'Short films gathering the strongest viewer engagement and critical appreciation across Cineverse.'
              : 'The newest independent works approved and published straight from filmmakers worldwide.'}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-10 lg:py-16">
        {error && (
          <div className="mb-8 rounded-md border border-[#DFBDC2] bg-[#F2E4E6] px-5 py-3.5 text-[15px] text-[#8C2F39]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <PosterCardSkeleton key={i} fluid />
            ))}
          </div>
        ) : films.length === 0 ? (
          <EmptyState
            icon={isTrending ? <Flame className="h-6 w-6" /> : <Sparkles className="h-6 w-6" />}
            eyebrow={isConfigured ? 'Empty Curation' : 'Backend Required'}
            title={isTrending ? 'No trending films yet' : 'No recent releases yet'}
            description={
              isConfigured
                ? 'Once short films are approved and start reaching audiences, this showcase updates automatically from the database.'
                : 'Connect Supabase in .env.local to stream live approved short films.'
            }
            action={
              <Link
                to="/creator"
                className="rounded-md bg-[#873B45] px-6 py-3 text-sm font-semibold text-[#FFFCF7] hover:bg-[#6E2E37]"
              >
                Submit a Film
              </Link>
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
      </section>
    </PageTransition>
  );
}
