import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MapPin, Users, Film, Globe } from 'lucide-react';
import {
  fetchPublicFilmmakerBySlug,
  toggleFollow,
} from '../../services/catalogService';
import type { CreatorProfile, FilmWithRelations } from '../../types/database';
import { FilmCard } from '../../components/FilmCard';
import { EmptyState } from '../../components/EmptyState';
import { PageTransition } from '../../components/MotionPrimitives';
import { SeoHead } from '../../components/SeoHead';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatCompactNumber, getErrorMessage } from '../../lib/format';
import { supabase } from '../../lib/supabase';

export function PublicFilmmakerPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const { success, error: showError } = useToast();
  const navigate = useNavigate();

  const [creator, setCreator] = useState<CreatorProfile | null>(null);
  const [films, setFilms] = useState<FilmWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    fetchPublicFilmmakerBySlug(slug)
      .then(async (res) => {
        if (!active) return;
        setCreator(res.creator);
        setFilms(res.films);
        if (res.creator && user) {
          const { data } = await supabase
            .from('follows')
            .select('id')
            .eq('follower_id', user.id)
            .eq('creator_id', res.creator.id)
            .maybeSingle();
          if (active) setIsFollowing(Boolean(data));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, user]);

  const handleFollow = async () => {
    if (!creator) return;
    if (!user) {
      showError('Sign in to follow filmmakers.');
      navigate('/login');
      return;
    }
    try {
      const next = await toggleFollow(creator.id, user.id, isFollowing);
      setIsFollowing(next);
      setCreator((prev) =>
        prev ? { ...prev, followers_count: Math.max(0, prev.followers_count + (next ? 1 : -1)) } : prev
      );
      success(next ? `Following ${creator.display_name}.` : 'Unfollowed.');
    } catch (err) {
      showError(getErrorMessage(err));
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-10">
        <div className="skeleton h-48 w-full rounded-[6px]" />
      </div>
    );
  }

  if (!creator) {
    return (
      <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
        <EmptyState
          eyebrow="Filmmaker"
          title="Profile not found"
          description="This creator profile does not exist or has not been published yet."
          action={
            <Link
              to="/"
              className="rounded-sm bg-[#873B45] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7]"
            >
              Back Home
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <PageTransition className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-10">
      <SeoHead
        title={`${creator.display_name} — Filmmaker Profile | CINEVERSE`}
        description={creator.bio || `Watch independent short films directed by ${creator.display_name} on CINEVERSE.`}
        path={`/filmmakers/${creator.slug}`}
        image={creator.avatar_url}
        type="profile"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: creator.display_name,
          description: creator.bio || undefined,
          image: creator.avatar_url || undefined,
          url: `https://cineverse-seven-nu.vercel.app/filmmakers/${creator.slug}`,
        }}
      />
      <div className="cv-card flex flex-col justify-between gap-6 p-8 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full border border-[#DED3C6] bg-[#EDE4D8]">
            {creator.avatar_url ? (
              <img src={creator.avatar_url} alt={creator.display_name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center font-serif text-4xl font-medium text-[#873B45]">
                {creator.display_name.slice(0, 1).toUpperCase()}
              </div>
            )}
          </div>
          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-[#873B45]">
              {creator.company_name ? creator.company_name : 'Independent Filmmaker'}
            </p>
            <h1 className="mt-1 font-serif text-4xl font-medium text-[#25211E]">{creator.display_name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#5C534B]">
              {(creator.city || creator.country) && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#873B45]" />
                  {[creator.city, creator.state, creator.country].filter(Boolean).join(', ')}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Film className="h-3.5 w-3.5 text-[#873B45]" />
                {creator.films_count} published
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-[#873B45]" />
                {formatCompactNumber(creator.followers_count)} followers
              </span>
              {creator.website_url && (
                <a
                  href={creator.website_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#873B45] hover:underline"
                >
                  <Globe className="h-3.5 w-3.5" />
                  Website
                </a>
              )}
            </div>
            {creator.bio && (
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#5C534B]">{creator.bio}</p>
            )}
          </div>
        </div>

        {user?.id !== creator.user_id && (
          <button
            type="button"
            onClick={handleFollow}
            className={`shrink-0 rounded-sm border px-6 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors ${
              isFollowing
                ? 'border-[#873B45]/45 bg-[#F2E4E6] text-[#873B45]'
                : 'border-[#25211E] bg-[#FFFCF7] text-[#25211E] hover:bg-[#25211E] hover:text-[#FFFCF7]'
            }`}
          >
            {isFollowing ? 'Following' : 'Follow'}
          </button>
        )}
      </div>

      <section className="mt-12">
        <div className="mb-6 border-b border-[#DED3C6] pb-3.5">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">
            Published Works
          </p>
          <h2 className="mt-1 font-serif text-3xl font-medium text-[#25211E]">Filmography</h2>
        </div>
        {films.length === 0 ? (
          <EmptyState
            compact
            title="No approved films published yet"
            description="This filmmaker's approved works will appear here once live."
          />
        ) : (
          <div className="grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {films.map((f) => (
              <FilmCard key={f.id} film={f} fluid />
            ))}
          </div>
        )}
      </section>
    </PageTransition>
  );
}
