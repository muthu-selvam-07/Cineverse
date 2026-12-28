import { Link } from 'react-router-dom';
import { Award, Play, Star } from 'lucide-react';
import type { FilmWithRelations } from '../types/database';
import { formatDurationShort } from '../lib/format';

interface FilmCardProps {
  film: FilmWithRelations;
  fluid?: boolean;
  progressPercent?: number;
}

export function FilmCard({ film, fluid = false, progressPercent }: FilmCardProps) {
  const poster = film.poster_url || film.thumbnail_url;

  return (
    <Link
      to={`/film/${film.id}`}
      className={`group block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#873B45] focus-visible:ring-offset-4 focus-visible:ring-offset-[#F5F0E8] ${
        fluid ? 'w-full' : 'w-[214px] shrink-0 sm:w-[248px] lg:w-[272px]'
      }`}
    >
      {/* Larger, visually rich 2:3 cinema poster frame */}
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[8px] border border-[#DED3C6] bg-[#EDE4D8] shadow-[0_6px_22px_-10px_rgba(37,33,30,0.16)] transition-all duration-300 ease-out group-hover:-translate-y-1.5 group-hover:border-[#BD8068] group-hover:shadow-[0_24px_46px_-18px_rgba(37,33,30,0.3)]">
        {poster ? (
          <img
            src={poster}
            alt={film.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-[#EDE4D8] p-6 text-center">
            <span className="font-serif text-2xl italic text-[#5C534B]">{film.title}</span>
            <span className="mt-2.5 font-mono text-xs uppercase tracking-[0.16em] text-[#766D65]">
              {film.release_year}
            </span>
          </div>
        )}

        {/* Warm espresso hover scrim over poster artwork for crisp readability */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#25211E]/80 via-[#25211E]/20 to-transparent opacity-0 transition-opacity duration-300 md:group-hover:opacity-100" />

        {/* Burgundy Play Button on hover */}
        <div className="pointer-events-none absolute inset-0 hidden items-center justify-center opacity-0 transition-all duration-300 md:flex md:group-hover:opacity-100">
          <span className="flex h-15 w-15 scale-90 items-center justify-center rounded-full bg-[#873B45] text-[#FFFCF7] shadow-xl transition-transform duration-300 md:group-hover:scale-100">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>

        {/* Award badge */}
        {film.is_award_winning && (
          <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-sm bg-[#FFFCF7]/95 px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#873B45] shadow-sm">
            <Award className="h-3 w-3" />
            <span>Selected</span>
          </div>
        )}

        {/* Hover metadata reveal inside poster bottom (desktop) */}
        <div className="pointer-events-none absolute inset-x-4 bottom-4 hidden translate-y-2 items-center justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-[#FFFCF7] opacity-0 transition-all duration-300 md:flex md:group-hover:translate-y-0 md:group-hover:opacity-100">
          <span className="truncate">{film.genre?.name ?? film.language?.name}</span>
          <span className="ml-2 shrink-0">{formatDurationShort(film.duration_seconds)}</span>
        </div>

        {/* Continue watching progress bar */}
        {typeof progressPercent === 'number' && progressPercent > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-[4px] bg-[#25211E]/25">
            <div
              className="h-full bg-[#873B45]"
              style={{ width: `${Math.min(100, Math.max(2, progressPercent))}%` }}
            />
          </div>
        )}
      </div>

      {/* Generous, larger editorial caption below poster (touch-friendly) */}
      <div className="mt-4">
        <div className="flex items-start justify-between gap-2.5">
          <h3 className="truncate font-serif text-[21px] font-medium leading-snug tracking-tight text-[#25211E] transition-colors duration-200 group-hover:text-[#873B45] sm:text-[23px]">
            {film.title}
          </h3>
          {Number(film.avg_rating) > 0 && (
            <span className="mt-1 inline-flex shrink-0 items-center gap-1 font-mono text-xs font-medium text-[#25211E]">
              <Star className="h-3 w-3 fill-[#BD8068] text-[#BD8068]" />
              {Number(film.avg_rating).toFixed(1)}
            </span>
          )}
        </div>

        <p className="mt-1 truncate text-[15px] text-[#5C534B]">{film.director}</p>

        <div className="mt-1.5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[#766D65]">
          {film.language?.name && <span>{film.language.name}</span>}
          {film.language?.name && <span>·</span>}
          <span>{formatDurationShort(film.duration_seconds)}</span>
          {film.genre?.name && (
            <>
              <span>·</span>
              <span className="truncate">{film.genre.name}</span>
            </>
          )}
        </div>
      </div>
    </Link>
  );
}
