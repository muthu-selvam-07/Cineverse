import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  ChevronDown,
  Bookmark,
  User,
  Menu,
  X,
  Clapperboard,
  ArrowUpRight,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { SearchModal } from '../components/SearchModal';
import { SetupBanner } from '../components/SetupBanner';
import { useAuth } from '../contexts/AuthContext';
import { fetchReferenceTaxonomies } from '../services/catalogService';
import { fetchPlatformSettings, type PlatformSettings } from '../config/features';
import type { Genre } from '../types/database';

const FALLBACK_GENRE_LINKS = [
  { name: 'Drama', slug: 'drama' },
  { name: 'Thriller', slug: 'thriller' },
  { name: 'Horror', slug: 'horror' },
  { name: 'Romance', slug: 'romance' },
  { name: 'Comedy', slug: 'comedy' },
  { name: 'Sci-Fi', slug: 'sci-fi' },
  { name: 'Documentary', slug: 'documentary' },
  { name: 'Animation', slug: 'animation' },
];

export function ViewerLayout() {
  const { user, profile } = useAuth();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [genresOpen, setGenresOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setGenresOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    fetchReferenceTaxonomies()
      .then(({ genres: g }) => setGenres(g))
      .catch(() => {});
    fetchPlatformSettings()
      .then((s) => setPlatformSettings(s))
      .catch(() => {});
  }, []);

  const genreLinks =
    genres.length > 0
      ? genres.slice(0, 12).map((g) => ({ name: g.name, slug: g.slug }))
      : FALLBACK_GENRE_LINKS;

  const isHome = location.pathname === '/';
  const isWatchPage = location.pathname.startsWith('/watch/');

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `cv-nav-link text-[15px] font-medium transition-colors ${
      isActive ? 'text-[#873B45] after:scale-x-100' : 'text-[#5C534B] hover:text-[#25211E]'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F0E8] text-[#25211E]">
      {/* Warm Editorial Sticky Header */}
      <header
        className={`sticky top-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'border-b border-[#DED3C6] bg-[#F5F0E8]/96 shadow-[0_6px_24px_-12px_rgba(37,33,30,0.14)] backdrop-blur-sm'
            : 'border-b border-[#DED3C6]/80 bg-[#F5F0E8]'
        }`}
      >
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-2 px-3.5 sm:h-[80px] sm:gap-4 sm:px-8 lg:px-10">
          {/* Left: Logo + Main Links */}
          <div className="flex items-center gap-9 xl:gap-12">
            <Link to="/" aria-label="Cineverse Home" className="shrink-0">
              <BrandLogo />
            </Link>

            <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary navigation">
              <NavLink to="/" end className={navLinkClass}>
                Home
              </NavLink>
              <NavLink to="/explore" className={navLinkClass}>
                Explore
              </NavLink>
              <NavLink to="/trending" className={navLinkClass}>
                Trending
              </NavLink>
              <NavLink to="/latest" className={navLinkClass}>
                Latest
              </NavLink>

              {/* Genres Dropdown */}
              <div
                className="relative"
                onMouseEnter={() => setGenresOpen(true)}
                onMouseLeave={() => setGenresOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setGenresOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-[15px] font-medium text-[#5C534B] transition-colors hover:text-[#25211E]"
                >
                  <span>Genres</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-200 ${genresOpen ? 'rotate-180' : ''}`}
                    strokeWidth={1.7}
                  />
                </button>

                <AnimatePresence>
                  {genresOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.16 }}
                      className="absolute left-0 top-full pt-3"
                    >
                      <div className="grid w-[360px] grid-cols-2 gap-1 rounded-lg border border-[#DED3C6] bg-[#FFFCF7] p-3 shadow-[0_22px_48px_-16px_rgba(37,33,30,0.2)]">
                        {genreLinks.map((g) => (
                          <Link
                            key={g.slug}
                            to={`/explore?genre=${g.slug}`}
                            className="rounded-md px-3.5 py-2.5 text-[14px] font-medium text-[#5C534B] transition-colors hover:bg-[#EDE4D8] hover:text-[#873B45]"
                          >
                            {g.name}
                          </Link>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </nav>
          </div>

          {/* Right: Search, Watchlist, Profile/Sign In, For Creators */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search films"
              className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-[#5C534B] transition-colors hover:bg-[#EDE4D8] hover:text-[#25211E]"
            >
              <Search className="h-4.5 w-4.5" strokeWidth={1.8} />
              <span className="hidden text-[15px] font-medium xl:inline">Search</span>
            </button>

            <NavLink
              to="/watchlist"
              aria-label="My Watchlist"
              className={({ isActive }) =>
                `hidden items-center gap-1.5 rounded-full px-3 py-2 text-[15px] font-medium transition-colors sm:inline-flex ${
                  isActive
                    ? 'bg-[#F2E4E6] text-[#873B45]'
                    : 'text-[#5C534B] hover:bg-[#EDE4D8] hover:text-[#25211E]'
                }`
              }
            >
              <Bookmark className="h-4.5 w-4.5" strokeWidth={1.8} />
              <span className="hidden xl:inline">Watchlist</span>
            </NavLink>

            {user ? (
              <Link
                to="/profile"
                className="hidden items-center gap-2 rounded-full border border-[#DED3C6] bg-[#FFFCF7] px-3 py-1.5 text-[14px] font-medium text-[#25211E] transition-colors hover:border-[#BD8068] sm:inline-flex"
              >
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name ?? 'Profile'}
                    className="h-6 w-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F2E4E6] text-[#873B45]">
                    <User className="h-3.5 w-3.5" />
                  </span>
                )}
                <span className="max-w-[100px] truncate pr-0.5">
                  {profile?.full_name?.split(' ')[0] || 'Profile'}
                </span>
              </Link>
            ) : (
              <Link
                to="/login"
                className="hidden px-3 py-2 text-[15px] font-medium text-[#25211E] transition-colors hover:text-[#873B45] sm:inline-flex"
              >
                Sign In
              </Link>
            )}

            {/* Distinctive Burgundy FOR CREATORS button -> ALWAYS navigates to /creator */}
            <Link
              to="/creator"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#873B45] px-2.5 py-2 text-[12px] font-semibold tracking-[0.02em] text-[#FFFCF7] shadow-sm transition-colors hover:bg-[#6E2E37] sm:gap-2 sm:px-5 sm:py-2.5 sm:text-[14px]"
            >
              <Clapperboard className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" strokeWidth={1.8} />
              <span className="max-[359px]:hidden">For Creators</span>
              <span className="hidden max-[359px]:inline">Creators</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="inline-flex items-center justify-center rounded-md p-2 text-[#25211E] hover:bg-[#EDE4D8] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
              className="overflow-hidden border-t border-[#DED3C6] bg-[#FFFCF7] lg:hidden"
            >
              <nav className="flex flex-col space-y-1 px-5 py-6">
                {[
                  { to: '/', label: 'Home' },
                  { to: '/explore', label: 'Explore' },
                  { to: '/trending', label: 'Trending' },
                  { to: '/latest', label: 'Latest' },
                  { to: '/watchlist', label: 'Watchlist' },
                  { to: '/history', label: 'Watch History' },
                  { to: user ? '/profile' : '/login', label: user ? 'My Profile' : 'Sign In / Register' },
                ].map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      `rounded-md px-3.5 py-3 text-[16px] font-medium transition-colors ${
                        isActive ? 'bg-[#F2E4E6] text-[#873B45]' : 'text-[#25211E] hover:bg-[#F5F0E8]'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}

                <div className="mt-4 border-t border-[#DED3C6] pt-5">
                  <p className="mb-3 px-3.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#766D65]">
                    Browse Genres
                  </p>
                  <div className="flex flex-wrap gap-2 px-3.5">
                    {genreLinks.slice(0, 8).map((g) => (
                      <Link
                        key={g.slug}
                        to={`/explore?genre=${g.slug}`}
                        className="rounded-full border border-[#DED3C6] bg-[#F5F0E8] px-3.5 py-1.5 text-sm text-[#5C534B] hover:border-[#873B45] hover:text-[#873B45]"
                      >
                        {g.name}
                      </Link>
                    ))}
                  </div>
                </div>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {platformSettings && !platformSettings.viewer_platform_enabled && (
          <div className="border-b border-[#E3CFAF] bg-[#F6ECDC] px-5 py-3 text-center text-sm text-[#6D4612]">
            {platformSettings.maintenance_message ||
              'Cineverse is currently undergoing brief scheduled maintenance. Some features may be temporarily limited.'}
          </div>
        )}
        {!isHome && !isWatchPage && (
          <div className="px-5 pt-5 sm:px-8 lg:px-10">
            <SetupBanner />
          </div>
        )}
        <Outlet />
      </main>

      {/* Rich Champagne Beige Footer */}
      {!isWatchPage && (
        <footer className="border-t border-[#D5C8B9] bg-[#E7DDD0]">
          <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
            <div className="grid gap-12 md:grid-cols-12">
              <div className="md:col-span-5">
                <BrandLogo subtitle="Independent Short Cinema" />
                <p className="mt-6 font-serif text-3xl font-medium italic leading-snug text-[#25211E]">
                  Every Story Deserves a Screen.
                </p>
                <p className="mt-4 max-w-md text-[16px] leading-relaxed text-[#5C534B]">
                  A curated streaming house connecting independent short-film directors, cinematographers, and storytellers with audiences who cherish cinema.
                </p>
              </div>

              <div className="md:col-span-2">
                <h4 className="mb-5 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#25211E]">
                  Watch
                </h4>
                <ul className="space-y-3 text-[15px] text-[#5C534B]">
                  <li><Link to="/" className="hover:text-[#873B45]">Home</Link></li>
                  <li><Link to="/explore" className="hover:text-[#873B45]">Explore Catalog</Link></li>
                  <li><Link to="/trending" className="hover:text-[#873B45]">Trending Films</Link></li>
                  <li><Link to="/latest" className="hover:text-[#873B45]">New Releases</Link></li>
                </ul>
              </div>

              <div className="md:col-span-2">
                <h4 className="mb-5 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#25211E]">
                  Library
                </h4>
                <ul className="space-y-3 text-[15px] text-[#5C534B]">
                  <li><Link to="/watchlist" className="hover:text-[#873B45]">My Watchlist</Link></li>
                  <li><Link to="/history" className="hover:text-[#873B45]">Watch History</Link></li>
                  <li><Link to="/profile" className="hover:text-[#873B45]">Viewer Profile</Link></li>
                  <li><Link to="/login" className="hover:text-[#873B45]">Sign In</Link></li>
                </ul>
              </div>

              <div className="md:col-span-3">
                <h4 className="mb-5 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#873B45]">
                  Filmmakers
                </h4>
                <p className="text-[15px] leading-relaxed text-[#5C534B]">
                  Submit your short film, monitor transcoding live, and reach real cinema audiences inside our dedicated Creator Studio.
                </p>
                <Link
                  to="/creator"
                  className="mt-6 inline-flex items-center gap-2 rounded-md bg-[#873B45] px-5 py-3 text-[14px] font-semibold text-[#FFFCF7] transition-colors hover:bg-[#6E2E37]"
                >
                  <span>Enter Creator Studio</span>
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-[#D5C8B9] pt-7 font-mono text-[11px] uppercase tracking-[0.14em] text-[#766D65]">
              <span>© {new Date().getFullYear()} Cineverse. All rights reserved.</span>
              <span>Curated Independent Cinema</span>
            </div>
          </div>
        </footer>
      )}

      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
