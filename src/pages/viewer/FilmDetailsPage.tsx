import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Play,
  Heart,
  Bookmark,
  Check,
  Share2,
  Flag,
  Star,
  Clock,
  Globe,
  MapPin,
  Subtitles,
  Eye,
  Award,
  Users,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteComment,
  fetchComments,
  fetchFilmById,
  fetchFilmEngagementState,
  fetchReviews,
  fetchSimilarFilms,
  postComment,
  submitFilmReport,
  toggleFollow,
  toggleLike,
  toggleWatchlist,
  upsertReview,
} from '../../services/catalogService';
import type { CommentItem, FilmWithRelations, ReviewItem } from '../../types/database';
import { FilmRow } from '../../components/FilmRow';
import { EmptyState } from '../../components/EmptyState';
import { PageTransition } from '../../components/MotionPrimitives';
import { SeoHead } from '../../components/SeoHead';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  formatCompactNumber,
  formatDuration,
  formatRelativeDate,
  getErrorMessage,
} from '../../lib/format';

export function FilmDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { success, error: showError } = useToast();

  const [film, setFilm] = useState<FilmWithRelations | null>(null);
  const [similar, setSimilar] = useState<FilmWithRelations[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [isLiked, setIsLiked] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [isWatchlisted, setIsWatchlisted] = useState(false);
  const [watchlistBusy, setWatchlistBusy] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [resumeSeconds, setResumeSeconds] = useState(0);

  const [commentBody, setCommentBody] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewHeadline, setReviewHeadline] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<
    'copyright' | 'inappropriate' | 'misleading' | 'audio_video_issue' | 'spam' | 'other'
  >('inappropriate');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<'reviews' | 'comments'>('reviews');

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    fetchFilmById(id)
      .then(async (found) => {
        if (!active) return;
        setFilm(found);
        if (found) {
          const [sim, cmts, revs, eng] = await Promise.all([
            fetchSimilarFilms(found),
            fetchComments(found.id),
            fetchReviews(found.id),
            fetchFilmEngagementState(found.id, found.creator_id, user?.id),
          ]);
          if (!active) return;
          setSimilar(sim);
          setComments(cmts);
          setReviews(revs);
          setIsLiked(eng.isLiked);
          setIsWatchlisted(eng.isWatchlisted);
          setIsFollowing(eng.isFollowing);
          setResumeSeconds(eng.resumeSeconds);
        }
      })
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, user?.id, showError]);

  const requireAuth = (actionLabel: string): boolean => {
    if (!user) {
      showError(`Please sign in to ${actionLabel}.`);
      navigate('/login');
      return false;
    }
    return true;
  };

  const handleLike = async () => {
    if (!film || likeBusy || !requireAuth('like films')) return;
    const prevLiked = isLiked;
    const prevCount = Number(film.likes_count || 0);
    const optimisticLiked = !prevLiked;
    const optimisticCount = Math.max(0, prevCount + (optimisticLiked ? 1 : -1));

    // Optimistic instant update (no page reload, scroll preserved)
    setLikeBusy(true);
    setIsLiked(optimisticLiked);
    setFilm((prev) => (prev ? { ...prev, likes_count: optimisticCount } : prev));
    try {
      await toggleLike(film.id, user!.id, prevLiked);
      success(optimisticLiked ? 'Added to Liked Films.' : 'Removed like.');
    } catch {
      // Roll back cleanly on network/server failure
      setIsLiked(prevLiked);
      setFilm((prev) => (prev ? { ...prev, likes_count: prevCount } : prev));
      showError('Could not update your like right now. Please try again.');
    } finally {
      setLikeBusy(false);
    }
  };

  const handleWatchlist = async () => {
    if (!film || watchlistBusy || !requireAuth('save films to your Watchlist')) return;
    const prevSaved = isWatchlisted;
    const optimisticSaved = !prevSaved;
    setWatchlistBusy(true);
    setIsWatchlisted(optimisticSaved);
    try {
      await toggleWatchlist(film.id, user!.id, prevSaved);
      success(optimisticSaved ? 'Saved to Watchlist.' : 'Removed from Watchlist.');
    } catch {
      setIsWatchlisted(prevSaved);
      showError('Could not update your Watchlist right now. Please try again.');
    } finally {
      setWatchlistBusy(false);
    }
  };

  const handleFollow = async () => {
    if (!film?.creator || followBusy || !requireAuth('follow filmmakers')) return;
    const prevFollowing = isFollowing;
    const prevFollowers = film.creator.followers_count;
    const optimisticFollowing = !prevFollowing;
    setFollowBusy(true);
    setIsFollowing(optimisticFollowing);
    setFilm((prev) =>
      prev?.creator
        ? {
            ...prev,
            creator: {
              ...prev.creator,
              followers_count: Math.max(0, prevFollowers + (optimisticFollowing ? 1 : -1)),
            },
          }
        : prev
    );
    try {
      await toggleFollow(film.creator.id, user!.id, prevFollowing);
      success(optimisticFollowing ? `Following ${film.creator.display_name}.` : 'Unfollowed creator.');
    } catch {
      setIsFollowing(prevFollowing);
      setFilm((prev) =>
        prev?.creator ? { ...prev, creator: { ...prev.creator, followers_count: prevFollowers } } : prev
      );
      showError('Could not update follow status right now. Please try again.');
    } finally {
      setFollowBusy(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: film?.title, text: film?.tagline ?? undefined, url: shareUrl });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      success('Film link copied to clipboard.');
    } catch {
      showError('Could not copy link. Copy the address bar URL manually.');
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!film || commentBusy || !requireAuth('post a comment')) return;
    const trimmed = commentBody.trim();
    if (!trimmed) return;

    const tempId = `temp-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const optimisticComment: CommentItem = {
      id: tempId,
      film_id: film.id,
      user_id: user!.id,
      parent_id: null,
      body: trimmed,
      is_edited: false,
      created_at: nowIso,
      updated_at: nowIso,
      author: {
        id: user!.id,
        display_name: profile?.full_name || user!.email?.split('@')[0] || 'You',
        avatar_url: profile?.avatar_url ?? null,
        is_creator: false,
      },
    };

    const prevCount = Number(film.comments_count || 0);
    setCommentBusy(true);
    setCommentBody('');
    setComments((prev) => [optimisticComment, ...prev]);
    setFilm((prev) => (prev ? { ...prev, comments_count: prevCount + 1 } : prev));

    try {
      await postComment(film.id, user!.id, trimmed);
      const refreshed = await fetchComments(film.id);
      setComments(refreshed);
      success('Comment posted.');
    } catch {
      setComments((prev) => prev.filter((c) => c.id !== tempId));
      setFilm((prev) => (prev ? { ...prev, comments_count: prevCount } : prev));
      setCommentBody(trimmed);
      showError('Could not post your comment. Please try again.');
    } finally {
      setCommentBusy(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!film) return;
    const prevComments = comments;
    const prevCount = Number(film.comments_count || 0);
    setComments((prev) => prev.filter((c) => c.id !== commentId));
    setFilm((prev) => (prev ? { ...prev, comments_count: Math.max(0, prevCount - 1) } : prev));
    try {
      await deleteComment(commentId);
      success('Comment removed.');
    } catch {
      setComments(prevComments);
      setFilm((prev) => (prev ? { ...prev, comments_count: prevCount } : prev));
      showError('Could not delete comment. Please try again.');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!film || reviewBusy || !requireAuth('rate and review films')) return;

    const prevReviews = reviews;
    const prevRating = film.avg_rating;
    const prevCount = film.ratings_count;
    const nowIso = new Date().toISOString();
    const optimisticReview: ReviewItem = {
      id: `temp-rev-${Date.now()}`,
      film_id: film.id,
      user_id: user!.id,
      rating: reviewRating,
      headline: reviewHeadline.trim() || null,
      body: reviewBody.trim() || null,
      created_at: nowIso,
      updated_at: nowIso,
      author: {
        id: user!.id,
        display_name: profile?.full_name || user!.email?.split('@')[0] || 'You',
        avatar_url: profile?.avatar_url ?? null,
        is_creator: false,
      },
    };
    const nextList = [optimisticReview, ...prevReviews.filter((r) => r.user_id !== user!.id)];
    const avg = Number((nextList.reduce((acc, r) => acc + r.rating, 0) / nextList.length).toFixed(2));

    setReviewBusy(true);
    setReviews(nextList);
    setFilm((prev) => (prev ? { ...prev, avg_rating: avg, ratings_count: nextList.length } : prev));

    try {
      await upsertReview({
        filmId: film.id,
        userId: user!.id,
        rating: reviewRating,
        headline: reviewHeadline,
        body: reviewBody,
      });
      const revs = await fetchReviews(film.id);
      setReviews(revs);
      const exactAvg = revs.length
        ? Number((revs.reduce((acc, r) => acc + r.rating, 0) / revs.length).toFixed(2))
        : 0;
      setFilm((prev) => (prev ? { ...prev, avg_rating: exactAvg, ratings_count: revs.length } : prev));
      setReviewHeadline('');
      setReviewBody('');
      success('Your review has been saved.');
    } catch {
      setReviews(prevReviews);
      setFilm((prev) => (prev ? { ...prev, avg_rating: prevRating, ratings_count: prevCount } : prev));
      showError('Could not save your review right now. Please try again.');
    } finally {
      setReviewBusy(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!film || !requireAuth('report a film')) return;
    setReportBusy(true);
    try {
      await submitFilmReport({
        filmId: film.id,
        reporterId: user!.id,
        reason: reportReason,
        details: reportDetails,
      });
      setReportOpen(false);
      setReportDetails('');
      success('Report submitted for moderation review.');
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setReportBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-10">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="skeleton aspect-[2/3] rounded-[6px] lg:col-span-4" />
          <div className="space-y-4 lg:col-span-8">
            <div className="skeleton h-4 w-40" />
            <div className="skeleton h-14 w-3/4" />
            <div className="skeleton h-28 w-full" />
            <div className="skeleton h-12 w-56" />
          </div>
        </div>
      </div>
    );
  }

  if (!film) {
    return (
      <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
        <EmptyState
          eyebrow="Unavailable"
          title="Film not found"
          description="This short film may still be awaiting approval, removed by its creator, or unavailable in the current database."
          action={
            <Link
              to="/explore"
              className="rounded-sm bg-[#873B45] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7]"
            >
              Browse Catalog
            </Link>
          }
        />
      </div>
    );
  }

  const locationText = [film.city, film.state, film.country].filter(Boolean).join(', ');
  const crewRows = [
    { role: 'Director', value: film.director },
    { role: 'Writer', value: film.writer },
    { role: 'Cinematography', value: film.cinematographer },
    { role: 'Editor', value: film.editor },
    { role: 'Music', value: film.music_composer },
  ].filter((x) => x.value);

  return (
    <PageTransition>
      <SeoHead
        title={`${film.title} (${film.release_year}) — Watch on CINEVERSE`}
        description={(film.tagline || film.description || '').slice(0, 160)}
        path={`/film/${film.id}`}
        image={film.thumbnail_url || film.poster_url}
        type="video.movie"
        noindex={film.status !== 'approved'}
        jsonLd={
          film.status === 'approved'
            ? {
                '@context': 'https://schema.org',
                '@type': 'Movie',
                name: film.title,
                description: film.description,
                image: film.poster_url || film.thumbnail_url || undefined,
                datePublished: film.published_at || `${film.release_year}-01-01`,
                duration: `PT${Math.floor(film.duration_seconds / 60)}M${film.duration_seconds % 60}S`,
                genre: film.genre?.name || undefined,
                inLanguage: film.language?.name || undefined,
                director: { '@type': 'Person', name: film.director },
                ...(film.ratings_count > 0
                  ? {
                      aggregateRating: {
                        '@type': 'AggregateRating',
                        ratingValue: Number(film.avg_rating).toFixed(1),
                        ratingCount: film.ratings_count,
                        bestRating: 5,
                        worstRating: 1,
                      },
                    }
                  : {}),
              }
            : null
        }
      />
      {/* Warm Soft Beige Backdrop Monograph Section */}
      <div className="border-b border-[#DED3C6] bg-[#EDE4D8]">
        {(film.thumbnail_url || film.poster_url) && (
          <div className="relative h-[240px] w-full overflow-hidden border-b border-[#DED3C6] bg-[#E7DDD0] sm:h-[320px] lg:h-[380px]">
            <img
              src={film.thumbnail_url || film.poster_url || ''}
              alt={`${film.title} backdrop`}
              className="h-full w-full object-cover object-center"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#EDE4D8] via-[#EDE4D8]/25 to-transparent" />
          </div>
        )}

        <div className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-10 lg:py-14">
          {film.status !== 'approved' && (
            <div className="mb-8 rounded-md border border-[#E3CFAF] bg-[#F6ECDC] px-4 py-3 text-xs text-[#6D4612]">
              <strong className="text-[#25211E]">Creator Preview:</strong> This film is currently{' '}
              <strong className="uppercase">{film.status}</strong> and is not publicly visible to viewers.
            </div>
          )}

          <div className={`grid gap-10 lg:grid-cols-12 lg:gap-14 ${(film.thumbnail_url || film.poster_url) ? 'lg:-mt-28 relative z-10' : ''}`}>
            {/* Large 2:3 Poster */}
            <div className="lg:col-span-4">
              <div className="overflow-hidden rounded-[8px] border border-[#DED3C6] bg-[#EDE4D8] shadow-[0_20px_50px_-20px_rgba(23,23,23,0.28)]">
                {film.poster_url ? (
                  <img
                    src={film.poster_url}
                    alt={film.title}
                    className="aspect-[2/3] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[2/3] w-full items-center justify-center p-8 text-center font-serif text-3xl italic text-[#766D65]">
                    {film.title}
                  </div>
                )}
              </div>

              {film.awards && film.awards.length > 0 && (
                <div className="mt-5 rounded-md border border-[#DED3C6] bg-[#F5F0E8] p-4">
                  <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">
                    <Award className="h-3.5 w-3.5" />
                    Festival Selections &amp; Awards
                  </p>
                  <ul className="space-y-1.5 text-xs text-[#25211E]">
                    {film.awards.map((award, i) => (
                      <li key={i}>• {award}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Film Metadata & Actions */}
            <div className="flex flex-col justify-end lg:col-span-8 lg:pt-24">
              <div className="flex flex-wrap items-center gap-2.5 font-mono text-[10px] uppercase tracking-[0.16em]">
                {film.language?.name && (
                  <span className="rounded-full bg-[#F2E4E6] px-2.5 py-0.5 font-medium text-[#873B45]">
                    {film.language.name}
                  </span>
                )}
                {film.genre?.name && <span className="text-[#5C534B]">{film.genre.name}</span>}
                <span className="text-[#CBBCAE]">·</span>
                <span className="rounded-sm border border-[#CBBCAE] px-1.5 py-0.5 font-medium text-[#25211E]">
                  {film.age_rating}
                </span>
                <span className="text-[#CBBCAE]">·</span>
                <span className="text-[#766D65]">{film.resolution_label}</span>
                <span className="text-[#CBBCAE]">·</span>
                <span className="text-[#766D65]">{film.aspect_ratio}</span>
              </div>

              <h1 className="mt-4 font-serif text-[44px] font-medium leading-[1.02] tracking-tight text-[#25211E] sm:text-[54px] lg:text-[62px]">
                {film.title}
              </h1>

              {film.tagline && (
                <p className="mt-3 font-serif text-2xl italic text-[#5C534B] sm:text-[26px]">
                  &ldquo;{film.tagline}&rdquo;
                </p>
              )}

              {/* Quick Specs Row */}
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs text-[#5C534B]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#873B45]" />
                  {formatDuration(film.duration_seconds)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-[#873B45]" />
                  {film.release_year}
                </span>
                {locationText && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#873B45]" />
                    {locationText}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-[#873B45]" />
                  {formatCompactNumber(film.views_count)} views
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-[#25211E]">
                  <Star className="h-3.5 w-3.5 fill-[#873B45] text-[#873B45]" />
                  {film.ratings_count > 0
                    ? `${Number(film.avg_rating).toFixed(1)} (${film.ratings_count})`
                    : 'Not rated yet'}
                </span>
                {film.has_subtitles && (
                  <span className="inline-flex items-center gap-1.5">
                    <Subtitles className="h-3.5 w-3.5 text-[#873B45]" />
                    Subtitles ({film.subtitles.length > 0 ? film.subtitles.map((s) => s.language).join(', ') : 'CC'})
                  </span>
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to={`/watch/${film.id}`}
                  className="inline-flex items-center gap-2.5 rounded-sm bg-[#873B45] px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7] shadow-sm transition-colors hover:bg-[#6E2E37]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{resumeSeconds > 10 ? `Resume (${formatDuration(resumeSeconds)})` : 'Watch Film'}</span>
                </Link>

                <button
                  type="button"
                  onClick={handleWatchlist}
                  className={`inline-flex items-center gap-2 rounded-sm border px-4 py-3.5 text-xs font-semibold uppercase tracking-[0.1em] transition-colors ${
                    isWatchlisted
                      ? 'border-[#873B45]/45 bg-[#F2E4E6] text-[#873B45]'
                      : 'border-[#CBBCAE] bg-[#FFFCF7] text-[#25211E] hover:border-[#25211E]'
                  }`}
                >
                  {isWatchlisted ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                  <span>{isWatchlisted ? 'In Watchlist' : 'Add to Watchlist'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleLike}
                  className={`inline-flex items-center gap-2 rounded-sm border px-4 py-3.5 text-xs font-semibold uppercase tracking-[0.1em] transition-colors ${
                    isLiked
                      ? 'border-[#873B45] bg-[#F2E4E6] text-[#873B45]'
                      : 'border-[#CBBCAE] bg-[#FFFCF7] text-[#25211E] hover:border-[#873B45] hover:text-[#873B45]'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
                  <span>{formatCompactNumber(film.likes_count)}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShare}
                  aria-label="Share film"
                  className="inline-flex items-center gap-2 rounded-sm border border-[#DED3C6] bg-[#F5F0E8] px-3.5 py-3.5 text-xs font-medium text-[#5C534B] transition-colors hover:border-[#25211E] hover:text-[#25211E]"
                >
                  <Share2 className="h-4 w-4" />
                  <span className="hidden sm:inline">Share</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (requireAuth('report a film')) setReportOpen(true);
                  }}
                  aria-label="Report film"
                  className="inline-flex items-center gap-2 rounded-sm border border-[#DED3C6] bg-[#F5F0E8] px-3.5 py-3.5 text-xs font-medium text-[#5C534B] transition-colors hover:border-[#873B45] hover:text-[#873B45]"
                >
                  <Flag className="h-4 w-4" />
                  <span className="hidden sm:inline">Report</span>
                </button>
              </div>

              {/* Synopsis */}
              <div className="mt-9 max-w-2xl border-t border-[#D5C8B9] pt-7">
                <h2 className="mb-3 font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
                  Synopsis
                </h2>
                <p className="whitespace-pre-line text-[17px] leading-[1.78] text-[#5C534B]">
                  {film.description}
                </p>
              </div>

              {/* Crew & Cast */}
              <div className="mt-8 grid gap-6 border-t border-[#DED3C6] pt-7 sm:grid-cols-2">
                <div>
                  <h3 className="mb-3 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-[#873B45]">
                    Credits
                  </h3>
                  <dl className="space-y-2 text-sm">
                    {crewRows.map((row) => (
                      <div key={row.role} className="flex justify-between gap-4 border-b border-[#DED3C6]/80 pb-1.5">
                        <dt className="text-[#766D65]">{row.role}</dt>
                        <dd className="text-right font-medium text-[#25211E]">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {film.cast_crew && film.cast_crew.length > 0 && (
                  <div>
                    <h3 className="mb-3 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-[#873B45]">
                      Cast &amp; Crew
                    </h3>
                    <dl className="space-y-2 text-sm">
                      {film.cast_crew.map((member, idx) => (
                        <div key={idx} className="flex justify-between gap-4 border-b border-[#DED3C6]/80 pb-1.5">
                          <dt className="text-[#766D65]">{member.role}</dt>
                          <dd className="text-right font-medium text-[#25211E]">{member.name}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>

              {/* Filmmaker Card */}
              {film.creator && (
                <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-md border border-[#DED3C6] bg-[#F5F0E8] p-5">
                  <Link
                    to={`/filmmakers/${film.creator.slug}`}
                    className="flex items-center gap-3.5 transition-opacity hover:opacity-85"
                  >
                    <div className="h-12 w-12 overflow-hidden rounded-full border border-[#DED3C6] bg-[#FFFCF7]">
                      {film.creator.avatar_url ? (
                        <img
                          src={film.creator.avatar_url}
                          alt={film.creator.display_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center font-serif text-lg font-medium text-[#873B45]">
                          {film.creator.display_name.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div>
                      <p className="font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-[#873B45]">
                        Presented By
                      </p>
                      <p className="font-serif text-xl font-medium text-[#25211E]">{film.creator.display_name}</p>
                      <p className="flex items-center gap-1.5 text-xs text-[#766D65]">
                        <Users className="h-3 w-3" />
                        <span>{formatCompactNumber(film.creator.followers_count)} followers</span>
                      </p>
                    </div>
                  </Link>

                  {user?.id !== film.owner_user_id && (
                    <button
                      type="button"
                      onClick={handleFollow}
                      className={`rounded-sm border px-5 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] transition-colors ${
                        isFollowing
                          ? 'border-[#873B45]/45 bg-[#F2E4E6] text-[#873B45]'
                          : 'border-[#25211E] bg-[#FFFCF7] text-[#25211E] hover:bg-[#25211E] hover:text-[#FFFCF7]'
                      }`}
                    >
                      {isFollowing ? 'Following' : 'Follow Filmmaker'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Reviews & Comments Section on Warm Ivory */}
      <div className="bg-[#F5F0E8]">
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
        <div className="mb-8 flex items-center gap-8 border-b border-[#DED3C6]">
          <button
            type="button"
            onClick={() => setActiveTab('reviews')}
            className={`border-b-2 pb-3 font-mono text-xs font-medium uppercase tracking-[0.16em] transition-colors ${
              activeTab === 'reviews'
                ? 'border-[#873B45] text-[#25211E]'
                : 'border-transparent text-[#766D65] hover:text-[#25211E]'
            }`}
          >
            Reviews ({reviews.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('comments')}
            className={`border-b-2 pb-3 font-mono text-xs font-medium uppercase tracking-[0.16em] transition-colors ${
              activeTab === 'comments'
                ? 'border-[#873B45] text-[#25211E]'
                : 'border-transparent text-[#766D65] hover:text-[#25211E]'
            }`}
          >
            Comments ({comments.length})
          </button>
        </div>

        {activeTab === 'reviews' ? (
          <div className="grid gap-10 lg:grid-cols-12">
            <form onSubmit={handleSubmitReview} className="cv-card space-y-4 p-6 lg:col-span-5">
              <h3 className="font-serif text-2xl font-medium text-[#25211E]">Rate this Film</h3>
              <div>
                <label className="cine-label">Your Rating</label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      aria-label={`Rate ${star} stars`}
                      className="p-1 transition-transform hover:scale-110"
                    >
                      <Star
                        className={`h-6 w-6 ${
                          star <= reviewRating
                            ? 'fill-[#873B45] text-[#873B45]'
                            : 'text-[#CBBCAE]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="cine-label">Headline (optional)</label>
                <input
                  type="text"
                  value={reviewHeadline}
                  onChange={(e) => setReviewHeadline(e.target.value)}
                  placeholder="A haunting study of silence and rain"
                  className="cine-input"
                  maxLength={140}
                />
              </div>
              <div>
                <label className="cine-label">Critique / Notes</label>
                <textarea
                  value={reviewBody}
                  onChange={(e) => setReviewBody(e.target.value)}
                  placeholder="Share what stayed with you..."
                  rows={4}
                  className="cine-input resize-none"
                  maxLength={3000}
                />
              </div>
              <button
                type="submit"
                disabled={reviewBusy}
                className="w-full rounded-sm bg-[#873B45] px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7] transition-colors hover:bg-[#6E2E37] disabled:opacity-50"
              >
                {reviewBusy ? 'Saving...' : 'Submit Review'}
              </button>
            </form>

            <div className="space-y-4 lg:col-span-7">
              {reviews.length === 0 ? (
                <EmptyState
                  compact
                  title="No reviews yet"
                  description="Be the first audience member to leave a rating and critical reflection."
                />
              ) : (
                reviews.map((rev) => (
                  <article key={rev.id} className="cv-card p-5">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#25211E]">
                          {rev.author?.display_name ?? 'Cineverse Member'}
                        </p>
                        <p className="font-mono text-[10px] text-[#766D65]">
                          {formatRelativeDate(rev.created_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${
                              i < rev.rating ? 'fill-[#873B45] text-[#873B45]' : 'text-[#CBBCAE]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    {rev.headline && (
                      <h4 className="mt-3 font-serif text-xl font-medium text-[#25211E]">{rev.headline}</h4>
                    )}
                    {rev.body && <p className="mt-2 text-sm leading-relaxed text-[#5C534B]">{rev.body}</p>}
                  </article>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl space-y-6">
            <form onSubmit={handlePostComment} className="cv-card space-y-3 p-5">
              <label className="cine-label">Add a Comment</label>
              <textarea
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                rows={3}
                placeholder="Discuss the cinematography, sound design, or performances..."
                className="cine-input resize-none"
                maxLength={2000}
              />
              <button
                type="submit"
                disabled={commentBusy || !commentBody.trim()}
                className="rounded-sm bg-[#25211E] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7] transition-colors hover:bg-[#873B45] disabled:opacity-50"
              >
                {commentBusy ? 'Posting...' : 'Post Comment'}
              </button>
            </form>

            {comments.length === 0 ? (
              <EmptyState
                compact
                title="Start the conversation"
                description="No comments yet on this screening."
              />
            ) : (
              <div className="cv-card divide-y divide-[#DED3C6]">
                {comments.map((c) => (
                  <div key={c.id} className="flex gap-3.5 p-5">
                    <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-[#DED3C6] bg-[#EDE4D8]">
                      {c.author?.avatar_url ? (
                        <img src={c.author.avatar_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-[#873B45]">
                          {(c.author?.display_name ?? 'C').slice(0, 1).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#25211E]">
                          {c.author?.display_name ?? 'Member'}{' '}
                          <span className="ml-2 font-mono text-[10px] font-normal text-[#766D65]">
                            {formatRelativeDate(c.created_at)}
                          </span>
                        </p>
                        {user?.id === c.user_id && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c.id)}
                            aria-label="Delete comment"
                            className="text-[#9A8F84] hover:text-[#8C2F39]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#5C534B]">{c.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Similar Film Recommendations */}
        <div className="mt-14 border-t border-[#DED3C6] pt-14">
          <FilmRow
            eyebrow="You May Also Appreciate"
            title="Related Films"
            viewAllTo={film.genre?.slug ? `/explore?genre=${film.genre.slug}` : '/explore'}
            films={similar}
            compact
          />
        </div>
        </div>
      </div>

      {/* Report Modal */}
      {reportOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#25211E]/40 p-4 backdrop-blur-[2px]"
          onClick={() => setReportOpen(false)}
        >
          <form
            onSubmit={handleSubmitReport}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-md border border-[#DED3C6] bg-[#FFFCF7] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-[#DED3C6] pb-3">
              <div>
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">
                  Report Content
                </p>
                <h3 className="mt-1 font-serif text-2xl font-medium text-[#25211E]">{film.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-full p-1 text-[#766D65] hover:bg-[#EDE4D8] hover:text-[#25211E]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <label className="cine-label">Reason</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value as typeof reportReason)}
                  className="cine-input"
                >
                  <option value="copyright">Copyright concern</option>
                  <option value="inappropriate">Inappropriate content</option>
                  <option value="spam">Spam</option>
                  <option value="misleading">Misleading information</option>
                  <option value="audio_video_issue">Audio / video issue</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="cine-label">Details</label>
                <textarea
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  rows={4}
                  placeholder="Provide any details or timestamps..."
                  className="cine-input resize-none"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-sm border border-[#CBBCAE] px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] text-[#5C534B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="rounded-sm bg-[#873B45] px-5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7] hover:bg-[#6E2E37] disabled:opacity-50"
              >
                {reportBusy ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </PageTransition>
  );
}
