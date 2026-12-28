import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, X, ArrowRight } from 'lucide-react';
import { fetchReferenceTaxonomies, searchAndFilterFilms } from '../services/catalogService';
import type { FilmWithRelations, Genre, Language } from '../types/database';
import { formatDurationShort } from '../lib/format';
import { isSupabaseConfigured } from '../lib/supabase';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function SearchModal({ open, onClose }: SearchModalProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FilmWithRelations[]>([]);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetchReferenceTaxonomies().then(({ languages: l, genres: g }) => {
      setLanguages(l);
      setGenres(g);
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !isSupabaseConfigured) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const items = await searchAndFilterFilms(
          {
            query: trimmed,
            searchBy: 'all',
            language: '',
            genre: '',
            country: '',
            state: '',
            city: '',
            duration: 'all',
            year: '',
            sort: 'popular',
          },
          languages,
          genres
        );
        setResults(items.slice(0, 8));
      } finally {
        setLoading(false);
      }
    }, 240);
    return () => window.clearTimeout(timer);
  }, [query, open, languages, genres]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onClose();
    navigate(`/explore?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[80] flex items-start justify-center bg-[#25211E]/42 px-4 pt-20 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-2xl overflow-hidden rounded-lg border border-[#DED3C6] bg-[#FFFCF7] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSubmit} className="flex items-center gap-3.5 border-b border-[#DED3C6] px-6 py-4">
              <Search className="h-5 w-5 shrink-0 text-[#873B45]" strokeWidth={1.8} />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search short films by title or director..."
                className="flex-1 bg-transparent font-serif text-2xl text-[#25211E] placeholder:text-[#9A8F84] focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search"
                className="rounded-full p-2 text-[#766D65] transition-colors hover:bg-[#EDE4D8] hover:text-[#25211E]"
              >
                <X className="h-5 w-5" />
              </button>
            </form>

            <div className="max-h-[60vh] overflow-y-auto p-6">
              {!isSupabaseConfigured ? (
                <p className="py-6 text-center text-base text-[#766D65]">
                  Connect Supabase in <code className="font-mono text-[#873B45]">.env.local</code> to search published short films.
                </p>
              ) : loading ? (
                <p className="py-6 text-center font-mono text-xs uppercase tracking-[0.18em] text-[#766D65]">
                  Searching catalog...
                </p>
              ) : query.trim() && results.length === 0 ? (
                <p className="py-6 text-center text-base text-[#766D65]">
                  No approved films matched &ldquo;{query.trim()}&rdquo;.
                </p>
              ) : results.length > 0 ? (
                <div className="divide-y divide-[#DED3C6]">
                  {results.map((film) => (
                    <button
                      key={film.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        navigate(`/film/${film.id}`);
                      }}
                      className="flex w-full items-center gap-4 rounded-md px-2 py-3.5 text-left transition-colors hover:bg-[#F5F0E8]"
                    >
                      <div className="h-20 w-14 shrink-0 overflow-hidden rounded-sm border border-[#DED3C6] bg-[#EDE4D8]">
                        {film.poster_url && (
                          <img src={film.poster_url} alt={film.title} className="h-full w-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-serif text-xl font-medium text-[#25211E]">{film.title}</p>
                        <p className="truncate text-sm text-[#766D65]">
                          Dir. {film.director} · {film.language?.name ?? ''} · {film.release_year}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-xs uppercase tracking-[0.1em] text-[#766D65]">
                        {formatDurationShort(film.duration_seconds)}
                      </span>
                    </button>
                  ))}
                  <button
                    type="submit"
                    className="flex w-full items-center justify-center gap-2 pt-5 text-sm font-semibold text-[#873B45] hover:text-[#6E2E37]"
                  >
                    <span>Open Full Explore Filters</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-[#766D65]">
                    Quick Browse
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {['Tamil', 'Telugu', 'Malayalam', 'Hindi'].map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(`/explore?language=${lang.toLowerCase()}`);
                        }}
                        className="rounded-full border border-[#DED3C6] bg-[#F5F0E8] px-4 py-2 text-sm font-medium text-[#5C534B] transition-colors hover:border-[#873B45] hover:bg-[#F2E4E6] hover:text-[#873B45]"
                      >
                        {lang}
                      </button>
                    ))}
                    {['Thriller', 'Horror', 'Romance', 'Comedy', 'Drama'].map((genre) => (
                      <button
                        key={genre}
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(`/explore?genre=${genre.toLowerCase()}`);
                        }}
                        className="rounded-full border border-[#DED3C6] bg-[#F5F0E8] px-4 py-2 text-sm font-medium text-[#5C534B] transition-colors hover:border-[#873B45] hover:bg-[#F2E4E6] hover:text-[#873B45]"
                      >
                        {genre}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
