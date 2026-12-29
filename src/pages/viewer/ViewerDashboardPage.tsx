import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bookmark,
  History,
  Heart,
  Users,
  Bell,
  Settings,
  LogOut,
  Play,
  CheckCheck,
  Clapperboard,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  fetchViewerLibrary,
  markNotificationRead,
  toggleFollow,
  toggleWatchlist,
} from '../../services/catalogService';
import { supabase } from '../../lib/supabase';
import type {
  CreatorProfile,
  FilmWithRelations,
  NotificationItem,
  WatchHistoryItem,
  WatchlistItem,
} from '../../types/database';
import { FilmCard } from '../../components/FilmCard';
import { EmptyState } from '../../components/EmptyState';
import { PageTransition } from '../../components/MotionPrimitives';
import { SeoHead } from '../../components/SeoHead';
import { formatDuration, formatRelativeDate, getErrorMessage } from '../../lib/format';

type TabKey = 'watchlist' | 'continue' | 'history' | 'liked' | 'following' | 'notifications' | 'settings';

export function ViewerDashboardPage({ defaultTab = 'watchlist' }: { defaultTab?: TabKey }) {
  const { user, profile, creatorProfile, isLoading: authLoading, refreshAccount, signOut } = useAuth();
  const { success, error: showError } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<TabKey>(defaultTab);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [history, setHistory] = useState<WatchHistoryItem[]>([]);
  const [likedFilms, setLikedFilms] = useState<FilmWithRelations[]>([]);
  const [followedCreators, setFollowedCreators] = useState<CreatorProfile[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState('');
  const [country, setCountry] = useState('');
  const [stateVal, setStateVal] = useState('');
  const [city, setCity] = useState('');
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? '');
      setCountry(profile.country ?? '');
      setStateVal(profile.state ?? '');
      setCity(profile.city ?? '');
      setEmailNotifications(Boolean(profile.email_notifications));
    }
  }, [profile]);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetchViewerLibrary(user.id)
      .then((res) => {
        if (!active) return;
        setWatchlist(res.watchlist);
        setHistory(res.history);
        setLikedFilms(res.likedFilms);
        setFollowedCreators(res.followedCreators);
        setNotifications(res.notifications);
      })
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, showError]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
        <div className="skeleton h-10 w-64" />
        <div className="skeleton mt-8 h-64 w-full" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
        <EmptyState
          eyebrow="Viewer Account"
          title="Sign in to access your library"
          description="Keep track of your Watchlist, Continue Watching progress, Liked Films, and followed independent filmmakers."
          action={
            <>
              <Link
                to="/login"
                className="rounded-sm bg-[#873B45] px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7] hover:bg-[#6E2E37]"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="rounded-sm border border-[#CBBCAE] bg-[#FFFCF7] px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#25211E] hover:border-[#25211E]"
              >
                Create Account
              </Link>
            </>
          }
        />
      </div>
    );
  }

  const continueWatching = history.filter((h) => !h.is_completed && h.progress_seconds > 5);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim() || null,
          country: country.trim() || null,
          state: stateVal.trim() || null,
          city: city.trim() || null,
          email_notifications: emailNotifications,
        })
        .eq('id', user.id);
      if (error) throw new Error(error.message);
      await refreshAccount();
      success('Profile settings updated.');
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRemoveWatchlist = async (filmId: string) => {
    try {
      await toggleWatchlist(filmId, user.id, true);
      setWatchlist((prev) => prev.filter((item) => item.film_id !== filmId));
      success('Removed from Watchlist.');
    } catch (err) {
      showError(getErrorMessage(err));
    }
  };

  const handleUnfollow = async (creatorId: string) => {
    try {
      await toggleFollow(creatorId, user.id, true);
      setFollowedCreators((prev) => prev.filter((c) => c.id !== creatorId));
      success('Unfollowed filmmaker.');
    } catch (err) {
      showError(getErrorMessage(err));
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    } catch (err) {
      showError(getErrorMessage(err));
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
    success('Signed out of Cineverse.');
  };

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'watchlist', label: 'My Watchlist', icon: <Bookmark className="h-4 w-4" />, badge: watchlist.length },
    { key: 'continue', label: 'Continue Watching', icon: <Play className="h-4 w-4" />, badge: continueWatching.length },
    { key: 'history', label: 'Watch History', icon: <History className="h-4 w-4" /> },
    { key: 'liked', label: 'Liked Films', icon: <Heart className="h-4 w-4" /> },
    { key: 'following', label: 'Followed Creators', icon: <Users className="h-4 w-4" /> },
    { key: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" />, badge: unreadCount },
    { key: 'settings', label: 'Profile Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <PageTransition>
      <SeoHead
        title="My Library — CINEVERSE"
        path="/profile"
        noindex
      />
      {/* Header Band */}
      <div className="border-b border-[#DED3C6] bg-[#EDE4D8]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-6 px-5 py-12 sm:px-8 lg:px-10">
          <div className="flex items-center gap-5">
            <div className="h-18 w-18 overflow-hidden rounded-full border border-[#CBBCAE] bg-[#FFFCF7] shadow-xs">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center font-serif text-3xl font-medium text-[#873B45]">
                  {(profile?.full_name || user.email || 'V').slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
                Viewer Library
              </p>
              <h1 className="break-words font-serif text-[32px] font-medium leading-tight text-[#25211E] sm:text-[46px]">
                {profile?.full_name || user.email}
              </h1>
              <p className="break-all text-sm text-[#766D65]">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/creator"
              className="inline-flex items-center gap-2 rounded-md border border-[#873B45] bg-[#FFFCF7] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#873B45] transition-colors hover:bg-[#873B45] hover:text-[#FFFCF7]"
            >
              <Clapperboard className="h-4 w-4" />
              <span>{creatorProfile ? 'Open Creator Studio' : 'For Creators'}</span>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 rounded-md border border-[#CBBCAE] bg-[#FFFCF7] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#5C534B] hover:border-[#8C2F39] hover:text-[#8C2F39]"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tabs + Body */}
      <div className="mx-auto grid max-w-[1440px] gap-8 px-5 py-10 sm:px-8 lg:grid-cols-12 lg:px-10 lg:py-14">
        <aside className="lg:col-span-3">
          <nav className="cv-card flex gap-1 overflow-x-auto p-2 lg:flex-col lg:overflow-visible">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`flex shrink-0 items-center justify-between gap-3 rounded-sm px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                  tab === item.key
                    ? 'bg-[#F2E4E6] text-[#873B45]'
                    : 'text-[#5C534B] hover:bg-[#F5F0E8] hover:text-[#25211E]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className={tab === item.key ? 'text-[#873B45]' : 'text-[#766D65]'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="rounded-full bg-[#FFFCF7] px-2 py-0.5 font-mono text-[10px] text-[#873B45] shadow-xs">
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </aside>

        <section className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="skeleton aspect-[2/3] rounded-[6px]" />
              ))}
            </div>
          ) : tab === 'watchlist' ? (
            watchlist.length === 0 ? (
              <EmptyState
                icon={<Bookmark className="h-5 w-5" />}
                title="Your Watchlist is empty"
                description="Save short films you want to watch later from the homepage or film detail pages."
                action={
                  <Link
                    to="/explore"
                    className="rounded-sm bg-[#873B45] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7] hover:bg-[#6E2E37]"
                  >
                    Explore Films
                  </Link>
                }
              />
            ) : (
              <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">
                {watchlist.map((item) => (
                  <div key={item.id} className="flex flex-col">
                    {item.film && <FilmCard film={item.film} fluid />}
                    <button
                      type="button"
                      onClick={() => handleRemoveWatchlist(item.film_id)}
                      className="mt-2 self-start font-mono text-[10px] uppercase tracking-[0.12em] text-[#766D65] hover:text-[#8C2F39]"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : tab === 'continue' ? (
            continueWatching.length === 0 ? (
              <EmptyState
                icon={<Play className="h-5 w-5" />}
                title="Nothing in progress"
                description="When you pause a short film midway, it appears here so you can resume right where you left off."
              />
            ) : (
              <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">
                {continueWatching.map((h) => (
                  <div key={h.id}>
                    {h.film && (
                      <Link to={`/watch/${h.film.id}`} className="group block">
                        <div className="relative aspect-[2/3] overflow-hidden rounded-[6px] border border-[#DED3C6] bg-[#EDE4D8]">
                          {h.film.poster_url && (
                            <img src={h.film.poster_url} alt={h.film.title} className="h-full w-full object-cover" />
                          )}
                          <div className="absolute inset-x-0 bottom-0 h-1 bg-black/20">
                            <div className="h-full bg-[#873B45]" style={{ width: `${h.completion_percent}%` }} />
                          </div>
                        </div>
                        <p className="mt-2.5 truncate font-serif text-lg font-medium text-[#25211E] group-hover:text-[#873B45]">
                          {h.film.title}
                        </p>
                        <p className="font-mono text-[10px] text-[#766D65]">
                          {formatDuration(h.progress_seconds)} / {formatDuration(h.duration_seconds)}
                        </p>
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )
          ) : tab === 'history' ? (
            history.length === 0 ? (
              <EmptyState
                icon={<History className="h-5 w-5" />}
                title="No watch history yet"
                description="Films you watch on Cineverse will be logged here privately."
              />
            ) : (
              <div className="cv-card divide-y divide-[#DED3C6]">
                {history.map((h) =>
                  h.film ? (
                    <Link
                      key={h.id}
                      to={`/watch/${h.film.id}`}
                      className="flex items-center gap-4 p-4 transition-colors hover:bg-[#F5F0E8]"
                    >
                      <div className="h-16 w-11 shrink-0 overflow-hidden rounded-sm border border-[#DED3C6] bg-[#EDE4D8]">
                        {h.film.poster_url && (
                          <img src={h.film.poster_url} alt="" className="h-full w-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-serif text-xl font-medium text-[#25211E]">{h.film.title}</p>
                        <p className="text-xs text-[#766D65]">Dir. {h.film.director}</p>
                        <div className="mt-2 h-[3px] w-full max-w-[160px] rounded-full bg-[#DED3C6]">
                          <div className="h-full rounded-full bg-[#873B45]" style={{ width: `${h.completion_percent}%` }} />
                        </div>
                      </div>
                      <div className="text-right font-mono text-[10px] text-[#766D65]">
                        <p className="font-medium text-[#873B45]">{Math.round(h.completion_percent)}%</p>
                        <p className="mt-1">{formatRelativeDate(h.last_watched_at)}</p>
                      </div>
                    </Link>
                  ) : null
                )}
              </div>
            )
          ) : tab === 'liked' ? (
            likedFilms.length === 0 ? (
              <EmptyState
                icon={<Heart className="h-5 w-5" />}
                title="No liked films yet"
                description="Tap the heart icon on any film to curate your personal favorites."
              />
            ) : (
              <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">
                {likedFilms.map((film) => (
                  <FilmCard key={film.id} film={film} fluid />
                ))}
              </div>
            )
          ) : tab === 'following' ? (
            followedCreators.length === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="Not following any filmmakers"
                description="Follow directors whose voices resonate with you to stay close to their upcoming releases."
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {followedCreators.map((c) => (
                  <div key={c.id} className="cv-card flex items-center justify-between gap-4 p-4">
                    <Link to={`/filmmakers/${c.slug}`} className="flex min-w-0 items-center gap-3">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-[#DED3C6] bg-[#EDE4D8]">
                        {c.avatar_url ? (
                          <img src={c.avatar_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center font-serif text-lg font-medium text-[#873B45]">
                            {c.display_name.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-serif text-xl font-medium text-[#25211E]">{c.display_name}</p>
                        <p className="font-mono text-[10px] text-[#766D65]">{c.films_count} films</p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleUnfollow(c.id)}
                      className="rounded-sm border border-[#CBBCAE] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[#5C534B] hover:border-[#8C2F39] hover:text-[#8C2F39]"
                    >
                      Unfollow
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : tab === 'notifications' ? (
            notifications.length === 0 ? (
              <EmptyState
                icon={<Bell className="h-5 w-5" />}
                title="All caught up"
                description="Notifications about new releases from filmmakers you follow will appear here."
              />
            ) : (
              <div className="cv-card divide-y divide-[#DED3C6]">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`flex items-start justify-between gap-4 p-4 ${n.is_read ? 'opacity-65' : 'bg-[#F2E4E6]/40'}`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#25211E]">{n.title}</p>
                      <p className="mt-1 text-xs text-[#5C534B]">{n.message}</p>
                      <p className="mt-1.5 font-mono text-[10px] text-[#766D65]">
                        {formatRelativeDate(n.created_at)}
                      </p>
                    </div>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n.id)}
                        className="shrink-0 text-[#873B45] hover:text-[#6E2E37]"
                        aria-label="Mark notification read"
                      >
                        <CheckCheck className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )
          ) : (
            <form onSubmit={handleSaveSettings} className="cv-card max-w-xl space-y-5 p-6 sm:p-8">
              <h2 className="font-serif text-2xl font-medium text-[#25211E]">Profile Settings</h2>
              <div>
                <label className="cine-label">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="cine-input"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="cine-label">Country</label>
                  <input type="text" value={country} onChange={(e) => setCountry(e.target.value)} className="cine-input" />
                </div>
                <div>
                  <label className="cine-label">State</label>
                  <input type="text" value={stateVal} onChange={(e) => setStateVal(e.target.value)} className="cine-input" />
                </div>
                <div>
                  <label className="cine-label">City</label>
                  <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className="cine-input" />
                </div>
              </div>
              <label className="flex items-center gap-3 text-sm text-[#5C534B]">
                <input
                  type="checkbox"
                  checked={emailNotifications}
                  onChange={(e) => setEmailNotifications(e.target.checked)}
                  className="accent-[#873B45]"
                />
                <span>Receive email updates for premieres and followed filmmakers</span>
              </label>
              <button
                type="submit"
                disabled={savingSettings}
                className="rounded-sm bg-[#873B45] px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7] hover:bg-[#6E2E37] disabled:opacity-50"
              >
                {savingSettings ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          )}
        </section>
      </div>
    </PageTransition>
  );
}
