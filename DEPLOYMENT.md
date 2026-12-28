# CINEVERSE — Production Deployment Guide

CINEVERSE supports **true separate deployments** from this single repository with zero code duplication:

| Website | Build Command | Output Dir | Recommended Domain | What Is Bundled |
| --- | --- | --- | --- | --- |
| **Viewer + Creator** | `npm run build:public` | `dist` | `https://cineverse.com` (`cineverse.com/creator`) | Viewer + Creator routes **only** (Owner Admin excluded from bundle) |
| **Owner Admin** | `npm run build:admin` | `dist-admin` | `https://admin.cineverse.com` | Owner Admin routes **only** (`noindex, nofollow`, zero public links) |

> **Local dev** (`npm run dev`) runs with mode `all` so Viewer (`/`), Creator (`/creator`), and Owner Admin (`/owner-control/login`) all remain accessible locally.

---

## 1. Deploy Public Website (`cineverse.com` + `cineverse.com/creator`) on Vercel

1. Import `https://github.com/muthu-selvam-07/Cineverse.git` into **Vercel**.
2. Project Settings:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build:public`
   - **Output Directory:** `dist`
3. Add **Environment Variables** (safe public keys only — never add `service_role` or `MUX_*` secrets here):
   - `VITE_SUPABASE_URL` = `https://fdobrdzuighzkfgslwbc.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = *(your Supabase publishable/anon key)*
   - `VITE_APP_MODE` = `public`
   - `VITE_APP_URL` = `https://cineverse.com` *(or your live `.vercel.app` URL)*
   - `VITE_ADMIN_SITE_URL` = `https://admin.cineverse.com`
   - `VITE_VIDEO_PROVIDER` = `mux`
4. Deploy. `vercel.json` handles SPA rewrites (`/creator`, `/film/:id`, `/watch/:id`, etc.) and security headers automatically.
5. Attach custom domain `cineverse.com` (and `www.cineverse.com` redirecting to apex) under **Project → Settings → Domains**.

---

## 2. Deploy Private Owner Admin (`admin.cineverse.com`) on Vercel

Create a **second Vercel project** pointing to the **same GitHub repository**:

1. Click **Add New → Project** → import `https://github.com/muthu-selvam-07/Cineverse.git`.
2. Name it e.g. `cineverse-owner-admin`.
3. Project Settings (matching `vercel.admin.json`):
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build:admin`
   - **Output Directory:** `dist-admin`
4. Add **Environment Variables**:
   - `VITE_SUPABASE_URL` = `https://fdobrdzuighzkfgslwbc.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = *(your Supabase publishable/anon key)*
   - `VITE_APP_MODE` = `admin`
   - `VITE_VIDEO_PROVIDER` = `mux`
5. Deploy, then attach custom domain `admin.cineverse.com` under **Project → Settings → Domains**.
6. *(Optional extra hardening)* Enable Vercel Deployment Protection / Cloudflare Access on `admin.cineverse.com` in addition to the built-in server-side `public.admin_roles` verification.

---

## 3. Supabase Production Configuration

1. **Authentication → URL Configuration**
   - **Site URL:** `https://cineverse.com`
   - **Redirect URLs:**
     - `https://cineverse.com/**`
     - `https://www.cineverse.com/**`
     - `https://admin.cineverse.com/**`
2. **Authentication → Security**
   - Enable **Leaked Password Protection** (HaveIBeenPwned check).
   - Rotate your Owner Admin password inside **Authentication → Users** if it was ever shared in plain text.
3. **Edge Functions → Secrets** (keep strictly server-side):
   - `VIDEO_PROVIDER=mux`
   - `MUX_TOKEN_ID`
   - `MUX_TOKEN_SECRET`
   - `MUX_WEBHOOK_SECRET`
   - `ALLOWED_ORIGINS=https://cineverse.com,https://www.cineverse.com,https://admin.cineverse.com` *(after setting this, redeploy Edge Functions to activate strict origin allowlisting from `supabase/functions/_shared/cors.ts`)*
4. **Owner Admin Enrollment** (`public.admin_roles`)
   - Already enrolled for `selvammuthu3547@gmail.com`. To enroll a dedicated admin-only email instead, add the user in **Supabase Auth → Users**, then run:
     ```sql
     INSERT INTO public.admin_roles (user_id, label, note)
     SELECT id, 'owner', 'Primary platform owner'
     FROM auth.users
     WHERE email = '<OWNER_EMAIL>';
     ```

---

## 4. Mux Production Configuration

1. Confirm webhook endpoint in **Mux Dashboard → Settings → Webhooks**:
   - URL: `https://fdobrdzuighzkfgslwbc.supabase.co/functions/v1/video-webhook`
   - Events: `video.upload.asset_created`, `video.asset.ready`, `video.asset.errored`
   - Signing Secret must match `MUX_WEBHOOK_SECRET` in Supabase Edge Function Secrets.
2. Confirm CORS / direct uploads allow `https://cineverse.com`.

---

## 5. DNS Records (When Connecting Custom Domain)

Point DNS records provided by Vercel:
- Apex `cineverse.com` → `A` record (`76.76.21.21` or Vercel-assigned value)
- `www.cineverse.com` → `CNAME` (`cname.vercel-dns.com`)
- `admin.cineverse.com` → `CNAME` (`cname.vercel-dns.com` or project-specific value from Vercel)
