# CINEVERSE — Complete Setup & Deployment Guide

> **Tagline:** Every Story Deserves a Screen.
>
> **Architecture:** Strictly **two user-facing website experiences** connected to a single Supabase backend:
> 1. **Viewer Website** (`/`, `/explore`, `/trending`, `/latest`, `/film/:id`, `/watch/:id`, `/watchlist`, `/history`, `/profile`, `/login`, `/register`, `/filmmakers/:slug`)
> 2. **Creator Website** (`/creator`, `/creator/login`, `/creator/register`, `/creator/dashboard`, `/creator/upload`, `/creator/films`, `/creator/analytics`, `/creator/subscription`, `/creator/settings`, `/creator/profile`)
>
> No third admin portal exists. Film approval, rejection, and hero curation happen securely through Supabase Studio SQL Editor (`service_role`).

---

## 1. Local Quick Start

```bash
cd C:\Users\selva\.gemini\antigravity\scratch\cineverse
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## 2. Supabase Project & Database Setup

> **Note:** Your Supabase free-tier organization (`selvammuthu3547@gmail.com's Org`) currently has 2 active projects (`smart-stock-audit` and `TailorConnect`). On the Supabase Free tier, only 2 active projects are allowed at a time. To launch Cineverse on its own database, either create a project in a new organization, pause an unused project, or upgrade your plan. **Do not run Cineverse migrations on `smart-stock-audit` or `TailorConnect`.**

Once you have a dedicated Supabase project:

1. Copy your **Project URL** and **Publishable Key** (`sb_publishable_...` or legacy `anon` key) from **Project Settings → Connect / API Keys** into `.env.local`:

   ```env
   VITE_SUPABASE_URL=https://<YOUR_PROJECT_REF>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<YOUR_PUBLISHABLE_KEY>
   ```

2. Run the migrations in order via **Supabase SQL Editor** or Supabase CLI (`supabase db push`):
   - `supabase/migrations/202612280001_init_cineverse.sql` — All 18 relational tables (`profiles`, `creator_profiles`, `films`, `genres`, `languages`, `film_views`, `watch_history`, `watchlists`, `likes`, `comments`, `reviews`, `follows`, `notifications`, `subscription_plans`, `subscriptions`, `upload_quotas`, `payments`, `film_reports`), foreign keys, GIN/B-tree indexes, triggers, `private` security helpers, and Row Level Security policies.
   - `supabase/migrations/202612280002_storage_and_rpcs.sql` — Storage buckets (`posters`, `thumbnails`, `avatars`, `subtitles`) with owner-scoped SELECT/INSERT/UPDATE/DELETE policies and secure RPCs (`become_creator`, `record_film_view`, `get_creator_quota_summary`, `get_creator_analytics`).

3. Seed reference data (required for languages, genres, and backend-configurable subscription plans):
   - Run `supabase/seed.sql`.

4. (Optional) Configure Authentication Redirect URLs in **Authentication → URL Configuration**:
   - Site URL: `http://localhost:5173` (or your production domain)
   - Additional Redirect URLs:
     - `http://localhost:5173/login`
     - `http://localhost:5173/creator/login`
   - For rapid local testing, you may temporarily toggle off **Confirm Email** in **Authentication → Providers → Email**.

---

## 3. Deploy Edge Functions & Secrets

```bash
supabase link --project-ref <YOUR_PROJECT_REF>

supabase functions deploy create-video-upload
supabase functions deploy video-webhook --no-verify-jwt
supabase functions deploy create-razorpay-order
supabase functions deploy verify-razorpay-payment
supabase functions deploy delete-film
```

### Video Hosting Secrets (choose ONE provider)

**Option A — Cloudflare Stream (recommended):**
```bash
supabase secrets set VIDEO_PROVIDER=cloudflare_stream
supabase secrets set CLOUDFLARE_ACCOUNT_ID=<YOUR_ACCOUNT_ID>
supabase secrets set CLOUDFLARE_STREAM_API_TOKEN=<STREAM_EDIT_TOKEN>
supabase secrets set CLOUDFLARE_STREAM_CUSTOMER_SUBDOMAIN=<customer-xxxx>
supabase secrets set CLOUDFLARE_STREAM_WEBHOOK_SECRET=<WEBHOOK_SECRET>
```
Configure Cloudflare Stream webhook URL to:
`https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/video-webhook`

**Option B — Mux:**
```bash
supabase secrets set VIDEO_PROVIDER=mux
supabase secrets set MUX_TOKEN_ID=<MUX_TOKEN_ID>
supabase secrets set MUX_TOKEN_SECRET=<MUX_TOKEN_SECRET>
supabase secrets set MUX_WEBHOOK_SECRET=<MUX_WEBHOOK_SECRET>
supabase secrets set APP_ORIGIN=https://your-cineverse-domain.com
```
Configure Mux webhook URL to the same `video-webhook` endpoint for `video.asset.ready` and `video.asset.errored`.

### Razorpay Subscription Payments (Test Mode)

```bash
supabase secrets set RAZORPAY_KEY_ID=rzp_test_xxxxxxxx
supabase secrets set RAZORPAY_KEY_SECRET=<YOUR_TEST_SECRET>
```

The app automatically detects `rzp_test_` keys and records `payments.is_test_mode = true`. Pricing is always read server-side from `public.subscription_plans` and verified with HMAC-SHA256 inside `verify-razorpay-payment`.

---

## 4. Film Moderation (SQL Editor — No Third Admin Portal)

Only approved films (`status = 'approved'`) are visible on the public Viewer website. Creators cannot self-approve their own films (enforced by both RLS and the `private.guard_and_enforce_film()` trigger).

```sql
-- View pending submissions
SELECT id, title, director, processing_status, created_at
FROM public.films
WHERE status = 'pending'
ORDER BY created_at DESC;

-- Approve a film (automatically sets published_at and notifies the creator)
UPDATE public.films
SET status = 'approved', published_at = now()
WHERE id = '<FILM_UUID>';

-- Feature a film in the homepage cinematic hero
UPDATE public.films SET is_featured_hero = false WHERE is_featured_hero = true;
UPDATE public.films SET is_featured_hero = true WHERE id = '<FILM_UUID>';

-- Mark a film as Award-Winning
UPDATE public.films
SET is_award_winning = true,
    awards = '["Official Selection — Indie Shorts Festival 2026"]'::jsonb
WHERE id = '<FILM_UUID>';

-- Reject a film with feedback
UPDATE public.films
SET status = 'rejected',
    rejection_reason = 'Audio mix peaks above -1dB; please upload a remastered cut.'
WHERE id = '<FILM_UUID>';
```

---

## 5. Optional Dev Sample Catalog

After registering at least one creator account via `/creator/register`, you can run `supabase/seed_sample_catalog.sql` in the SQL Editor to populate sample approved films using the bundled bespoke poster artwork inside `public/posters/`.

---

## 6. End-to-End Test Checklist

- [ ] Viewer registration (`/register`) & login (`/login`) stay in Viewer experience (`/`)
- [ ] Clicking **FOR CREATORS** on Viewer header navigates directly to `/creator`
- [ ] `/creator` shows creator login/register when unauthenticated
- [ ] Direct visit to `/creator/dashboard` redirects unauthenticated visitors to `/creator/login`
- [ ] Creator registration (`/creator/register`) uploads portrait to `avatars`, creates `creator_profiles`, FREE subscription, and `upload_quotas` row, and lands on `/creator/dashboard`
- [ ] Creator can browse `/` as a viewer without creating a second account
- [ ] Viewer-only account visiting `/creator` is guided to complete creator onboarding without unauthorized dashboard access
- [ ] 9-step upload validates file size, duration, copyright confirmation, and plan quota server-side
- [ ] Unconfigured video provider returns honest HTTP `503` setup message (no fake upload success)
- [ ] Film approval via SQL Editor triggers creator notification and makes the film appear on `/`, `/explore`, `/trending`, `/latest`, and `/film/:id`
- [ ] Multi-filter Explore supports title/director, language, genre, country, state, city, duration, year, and sorting simultaneously
- [ ] Watchlist, Likes, Reviews, Comments, Follow, Continue Watching, and Reports persist in PostgreSQL
- [ ] SPA refresh works on direct URLs (`/film/:id`, `/creator/analytics`, etc.) via `vercel.json` rewrite
