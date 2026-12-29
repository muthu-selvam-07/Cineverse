import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Film,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { SetupBanner } from '../../components/SetupBanner';
import { RevealSection } from '../../components/MotionPrimitives';
import { SeoHead } from '../../components/SeoHead';

const BENEFITS = [
  {
    icon: Film,
    title: 'Adaptive Cinema Streaming',
    body: 'Direct uploads transcode into crisp adaptive HLS streams engineered for phones, laptops, and large screens.',
  },
  {
    icon: ShieldCheck,
    title: '100% Creator Owned',
    body: 'Keep full rights to your film, music, and festival runs. Cineverse only requests a non-exclusive streaming license.',
  },
  {
    icon: BarChart3,
    title: 'Honest Audience Telemetry',
    body: 'Measure real views, unique viewers, watch duration, and completion percentages pulled directly from playback events.',
  },
];

const STEPS = [
  {
    num: '01',
    icon: Upload,
    title: 'Upload Your Master',
    body: 'Upload your short film directly to secure video infrastructure with live progress tracking and automatic validation.',
  },
  {
    num: '02',
    icon: Sparkles,
    title: 'Add Story & Credits',
    body: 'Pair your poster, widescreen still, synopsis, cast & crew, subtitles, and content rating in one guided studio.',
  },
  {
    num: '03',
    icon: CheckCircle2,
    title: 'Curated Review & Release',
    body: 'Once encoding verifies ready, submit for approval. Approved works premiere globally across the Viewer experience.',
  },
];

export function CreatorAuthLayout({
  children,
  headline = 'Your Story. Your Screen.',
  subcopy = 'Share your short films with an audience that loves cinema.',
}: {
  children: React.ReactNode;
  headline?: string;
  subcopy?: string;
}) {
  return (
    <div className="min-h-screen bg-[#F5F0E8] text-[#25211E]">
      <SeoHead
        title="CINEVERSE For Creators — Share Your Short Films"
        description="Upload your independent short films, reach cinema audiences worldwide, and track real viewer analytics inside CINEVERSE Creator Studio."
        path="/creator"
      />
      {/* Independent Creator Portal Header */}
      <header className="sticky top-0 z-40 border-b border-[#DED3C6] bg-[#F5F0E8]/96 backdrop-blur-sm">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-2 px-4 sm:h-[80px] sm:gap-4 sm:px-8 lg:px-10">
          <Link to="/creator" className="min-w-0 shrink">
            <BrandLogo subtitle="For Creators" />
          </Link>
          <div className="flex shrink-0 items-center gap-2 sm:gap-5">
            <Link
              to="/creator/login"
              className="cv-nav-link hidden text-[15px] font-medium text-[#5C534B] hover:text-[#25211E] sm:inline-block"
            >
              Sign In
            </Link>
            <Link
              to="/creator/register"
              className="whitespace-nowrap rounded-md bg-[#873B45] px-3 py-2 text-[12px] font-semibold tracking-[0.03em] text-[#FFFCF7] transition-colors hover:bg-[#6E2E37] sm:px-4 sm:py-2.5 sm:text-[13px]"
            >
              Join as Creator
            </Link>
            <Link
              to="/"
              className="hidden items-center gap-1.5 text-[14px] font-medium text-[#766D65] hover:text-[#25211E] sm:inline-flex"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Viewer Site</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Split: Warm Ivory (#F5F0E8) */}
      <section className="border-b border-[#DED3C6] bg-[#F5F0E8]">
        <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-14 sm:px-8 lg:grid-cols-12 lg:items-center lg:px-10 lg:py-20">
          <div className="lg:col-span-6">
            <p className="font-mono text-xs font-medium uppercase tracking-[0.22em] text-[#873B45]">
              Cineverse Creator Studio
            </p>
            <h1 className="mt-4 break-words font-serif text-[36px] font-medium leading-[1.04] tracking-tight text-[#25211E] sm:text-[56px] xl:text-[70px]">
              {headline}
            </h1>
            <p className="mt-5 max-w-lg text-[18px] leading-relaxed text-[#5C534B]">
              {subcopy}
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/creator/register"
                className="inline-flex items-center gap-2 rounded-sm bg-[#873B45] px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7] transition-colors hover:bg-[#6E2E37]"
              >
                <span>Join as Creator</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 rounded-sm border border-[#CBBCAE] bg-[#FFFCF7] px-5 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#25211E] transition-colors hover:border-[#25211E]"
              >
                How It Works
              </a>
            </div>

            <div className="mt-10 overflow-hidden rounded-[8px] border border-[#DED3C6] bg-[#EDE4D8] shadow-[0_18px_40px_-20px_rgba(23,23,23,0.2)]">
              <img
                src="/posters/creator-studio-hero.jpg"
                alt="Independent filmmaker camera setup"
                className="aspect-[16/9] w-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-6 lg:pl-6">
            <div className="mx-auto w-full max-w-lg">
              <div className="mb-5">
                <SetupBanner compact />
              </div>
              <div className="cv-card p-7 shadow-[0_12px_40px_-20px_rgba(23,23,23,0.12)] sm:p-9">
                {children}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Creator Benefits — Soft Beige Band */}
      <section className="border-b border-[#DED3C6] bg-[#EDE4D8]">
        <RevealSection className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="mb-12 max-w-2xl">
            <p className="font-mono text-xs font-medium uppercase tracking-[0.22em] text-[#873B45]">
              Built for Filmmakers
            </p>
            <h2 className="mt-3 font-serif text-[36px] font-medium leading-[1.1] tracking-tight text-[#25211E] sm:text-[44px]">
              A calmer home for independent cinema.
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {BENEFITS.map(({ icon: Icon, title, body }) => (
              <div key={title} className="cv-card p-8">
                <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-full border border-[#DED3C6] bg-[#F5F0E8] text-[#873B45]">
                  <Icon className="h-5 w-5" strokeWidth={1.7} />
                </div>
                <h3 className="font-serif text-[26px] font-medium text-[#25211E]">{title}</h3>
                <p className="mt-3 text-[16px] leading-relaxed text-[#5C534B]">{body}</p>
              </div>
            ))}
          </div>
        </RevealSection>
      </section>

      {/* How It Works — Warm Ivory Band */}
      <section id="how-it-works" className="border-b border-[#DED3C6] bg-[#F5F0E8]">
        <RevealSection className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs font-medium uppercase tracking-[0.22em] text-[#873B45]">
                Upload &amp; Publishing Process
              </p>
              <h2 className="mt-3 font-serif text-[36px] font-medium leading-[1.1] tracking-tight text-[#25211E] sm:text-[44px]">
                From final cut to premiere in three steps.
              </h2>
            </div>
            <Link
              to="/creator/register"
              className="cv-nav-link text-[15px] font-medium text-[#873B45]"
            >
              Start Submitting →
            </Link>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {STEPS.map(({ num, icon: Icon, title, body }) => (
              <div key={num} className="cv-card p-8">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-semibold text-[#BD8068]">{num}</span>
                  <Icon className="h-5 w-5 text-[#873B45]" />
                </div>
                <h3 className="mt-6 font-serif text-[26px] font-medium text-[#25211E]">{title}</h3>
                <p className="mt-3 text-[16px] leading-relaxed text-[#5C534B]">{body}</p>
              </div>
            ))}
          </div>
        </RevealSection>
      </section>

      {/* Creator Footer — Champagne Beige */}
      <footer className="bg-[#E7DDD0]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-10 sm:px-8 lg:px-10">
          <div className="flex items-center gap-4">
            <BrandLogo compact subtitle="Creator Studio" />
            <span className="hidden text-xs text-[#766D65] sm:inline">
              Every Story Deserves a Screen.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-6 font-mono text-[10px] uppercase tracking-[0.14em] text-[#766D65]">
            <Link to="/" className="hover:text-[#25211E]">Viewer Site</Link>
            <Link to="/creator/login" className="hover:text-[#25211E]">Sign In</Link>
            <Link to="/creator/register" className="text-[#873B45] hover:underline">Register</Link>
            <span>© {new Date().getFullYear()} Cineverse</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
