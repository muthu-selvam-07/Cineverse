import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, MapPin, Users, Film, Globe } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { fetchCreatorFilms } from '../../services/creatorService';
import type { FilmWithRelations } from '../../types/database';
import { FilmCard } from '../../components/FilmCard';
import { EmptyState } from '../../components/EmptyState';
import { PageTransition } from '../../components/MotionPrimitives';
import { formatCompactNumber } from '../../lib/format';

export function CreatorProfilePage() {
  const { user, creatorProfile } = useAuth();
  const [films, setFilms] = useState<FilmWithRelations[]>([]);

  useEffect(() => {
    if (!user) return;
    fetchCreatorFilms(user.id)
      .then((all) => setFilms(all.filter((f) => f.status === 'approved')))
      .catch(() => {});
  }, [user]);

  if (!creatorProfile) return null;

  return (
    <PageTransition className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DED3C6] pb-6">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
            Audience Preview
          </p>
          <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[48px]">Public Profile</h1>
        </div>
        <div className="flex gap-3">
          <Link
            to="/creator/settings"
            className="rounded-sm border border-[#CBBCAE] bg-[#FFFCF7] px-4 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#25211E] hover:border-[#25211E]"
          >
            Edit Profile
          </Link>
          <Link
            to={`/filmmakers/${creatorProfile.slug}`}
            className="inline-flex items-center gap-1.5 rounded-sm bg-[#873B45] px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#FFFCF7] hover:bg-[#6E2E37]"
          >
            <span>Open Public Page</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Preview Card */}
      <div className="cv-card p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full border border-[#DED3C6] bg-[#EDE4D8]">
            {creatorProfile.avatar_url ? (
              <img src={creatorProfile.avatar_url} alt={creatorProfile.display_name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center font-serif text-4xl font-medium text-[#873B45]">
                {creatorProfile.display_name.slice(0, 1).toUpperCase()}
              </div>
            )}
          </div>
          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">
              {creatorProfile.company_name || 'Independent Filmmaker'}
            </p>
            <h2 className="mt-1 font-serif text-4xl font-medium text-[#25211E]">{creatorProfile.display_name}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#5C534B]">
              {(creatorProfile.city || creatorProfile.country) && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#873B45]" />
                  {[creatorProfile.city, creatorProfile.state, creatorProfile.country].filter(Boolean).join(', ')}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Film className="h-3.5 w-3.5 text-[#873B45]" />
                {films.length} approved
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-[#873B45]" />
                {formatCompactNumber(creatorProfile.followers_count)} followers
              </span>
              {creatorProfile.website_url && (
                <a href={creatorProfile.website_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-[#873B45] hover:underline">
                  <Globe className="h-3.5 w-3.5" /> Website
                </a>
              )}
            </div>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#5C534B]">
              {creatorProfile.bio || 'No biography written yet. Add your filmmaking story in Settings.'}
            </p>
          </div>
        </div>
      </div>

      <div>
        <h3 className="mb-5 font-serif text-2xl font-medium text-[#25211E]">Published Filmography</h3>
        {films.length === 0 ? (
          <EmptyState
            compact
            title="No approved films on your public profile yet"
            description="Once your submitted films pass review, they appear here automatically for viewers."
          />
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
            {films.map((film) => (
              <FilmCard key={film.id} film={film} fluid />
            ))}
          </div>
        )}
      </div>
    </PageTransition>
  );
}
