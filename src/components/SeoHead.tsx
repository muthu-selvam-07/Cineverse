import { useEffect } from 'react';

const SITE_ORIGIN = (
  import.meta.env.VITE_APP_URL ||
  (typeof window !== 'undefined' ? window.location.origin : 'https://cineverse-seven-nu.vercel.app')
).replace(/\/$/, '');

const DEFAULT_TITLE = 'CINEVERSE — Independent Short Film Streaming | Every Story Deserves a Screen';
const DEFAULT_DESCRIPTION =
  'CINEVERSE is a curated independent short-film streaming platform connecting filmmakers and audiences worldwide. Every Story Deserves a Screen.';
const DEFAULT_IMAGE = `${SITE_ORIGIN}/posters/hero-monsoon-line.jpg`;

interface SeoHeadProps {
  title?: string;
  description?: string;
  path?: string;
  image?: string | null;
  type?: 'website' | 'video.movie' | 'profile';
  noindex?: boolean;
  jsonLd?: Record<string, unknown> | null;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function SeoHead({
  title = DEFAULT_TITLE,
  description = DEFAULT_DESCRIPTION,
  path = '/',
  image,
  type = 'website',
  noindex = false,
  jsonLd = null,
}: SeoHeadProps) {
  useEffect(() => {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const canonicalUrl = `${SITE_ORIGIN}${cleanPath}`;
    const resolvedImage = image
      ? image.startsWith('http')
        ? image
        : `${SITE_ORIGIN}${image.startsWith('/') ? image : `/${image}`}`
      : DEFAULT_IMAGE;

    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta(
      'name',
      'robots',
      noindex
        ? 'noindex, nofollow, noarchive'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    );
    upsertCanonical(canonicalUrl);

    upsertMeta('property', 'og:type', type);
    upsertMeta('property', 'og:site_name', 'CINEVERSE');
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', resolvedImage);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', resolvedImage);

    const scriptId = 'cv-jsonld-page';
    const existing = document.getElementById(scriptId);
    if (jsonLd) {
      const script = existing ?? document.createElement('script');
      script.id = scriptId;
      script.setAttribute('type', 'application/ld+json');
      script.textContent = JSON.stringify(jsonLd);
      if (!existing) document.head.appendChild(script);
    } else if (existing) {
      existing.remove();
    }

    return () => {
      const leftover = document.getElementById(scriptId);
      if (leftover && jsonLd) leftover.remove();
    };
  }, [title, description, path, image, type, noindex, jsonLd]);

  return null;
}
