import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ArrowUpRight } from 'lucide-react';
import type { FilmWithRelations } from '../types/database';
import { FilmCard } from './FilmCard';
import { RevealSection } from './MotionPrimitives';

interface FilmRowProps {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  viewAllTo?: string;
  viewAllLabel?: string;
  films: FilmWithRelations[];
  emptyMessage?: string;
  compact?: boolean;
}

export function FilmRow({
  title,
  eyebrow,
  subtitle,
  viewAllTo,
  viewAllLabel = 'View All',
  films,
  emptyMessage,
  compact = false,
}: FilmRowProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  const scrollBy = (direction: 'left' | 'right') => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(360, el.clientWidth * 0.78);
    el.scrollBy({ left: direction === 'left' ? -distance : distance, behavior: 'smooth' });
  };

  return (
    <RevealSection className={compact ? 'py-8' : 'py-2'}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#DED3C6] pb-5">
        <div>
          {eyebrow && (
            <p className="mb-2 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#873B45]">
              {eyebrow}
            </p>
          )}
          <h2 className="font-serif text-[32px] font-medium leading-[1.08] tracking-tight text-[#25211E] sm:text-[38px] lg:text-[42px]">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-2 max-w-2xl text-[16px] text-[#766D65]">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-4">
          {films.length > 0 && (
            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => scrollBy('left')}
                aria-label={`Scroll ${title} left`}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#CBBCAE] bg-[#FFFCF7] text-[#5C534B] transition-colors hover:border-[#873B45] hover:bg-[#873B45] hover:text-[#FFFCF7]"
              >
                <ChevronLeft className="h-4.5 w-4.5" strokeWidth={1.7} />
              </button>
              <button
                type="button"
                onClick={() => scrollBy('right')}
                aria-label={`Scroll ${title} right`}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#CBBCAE] bg-[#FFFCF7] text-[#5C534B] transition-colors hover:border-[#873B45] hover:bg-[#873B45] hover:text-[#FFFCF7]"
              >
                <ChevronRight className="h-4.5 w-4.5" strokeWidth={1.7} />
              </button>
            </div>
          )}

          {viewAllTo && (
            <Link
              to={viewAllTo}
              className="cv-nav-link inline-flex items-center gap-1 text-[15px] font-medium text-[#5C534B] transition-colors hover:text-[#873B45]"
            >
              <span>{viewAllLabel}</span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>

      {films.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-dashed border-[#CBBCAE] bg-[#FFFCF7]/75 px-6 py-9 text-[15px] text-[#766D65]">
          <span>{emptyMessage ?? 'No approved films published in this collection yet.'}</span>
          <Link
            to="/creator"
            className="shrink-0 font-semibold text-[#873B45] hover:underline"
          >
            Submit a film →
          </Link>
        </div>
      ) : (
        <div
          ref={scrollerRef}
          className="no-scrollbar flex gap-6 overflow-x-auto pb-4 scroll-smooth"
        >
          {films.map((film) => (
            <FilmCard key={film.id} film={film} />
          ))}
        </div>
      )}
    </RevealSection>
  );
}
