-- =============================================================================
-- CINEVERSE: Required Reference Seed (Languages, Genres & Subscription Plans)
-- Safe to run idempotently on production and development databases.
-- =============================================================================

insert into public.languages (name, slug, native_name, iso_code, sort_order) values
  ('Tamil', 'tamil', 'தமிழ்', 'ta', 1),
  ('Telugu', 'telugu', 'తెలుగు', 'te', 2),
  ('Malayalam', 'malayalam', 'മലയാളം', 'ml', 3),
  ('Hindi', 'hindi', 'हिन्दी', 'hi', 4),
  ('Kannada', 'kannada', 'ಕನ್ನಡ', 'kn', 5),
  ('Bengali', 'bengali', 'বাংলা', 'bn', 6),
  ('Marathi', 'marathi', 'मराठी', 'mr', 7),
  ('English', 'english', 'English', 'en', 8),
  ('Korean', 'korean', '한국어', 'ko', 9),
  ('French', 'french', 'Français', 'fr', 10),
  ('Japanese', 'japanese', '日本語', 'ja', 11),
  ('Spanish', 'spanish', 'Español', 'es', 12)
on conflict (slug) do update set
  name = excluded.name,
  native_name = excluded.native_name,
  iso_code = excluded.iso_code,
  sort_order = excluded.sort_order;

insert into public.genres (name, slug, description, sort_order, is_featured) values
  ('Drama', 'drama', 'Character-driven cinema exploring human tension, memory, and quiet transformation.', 1, true),
  ('Thriller', 'thriller', 'Taut psychological suspense, noir pacing, and high-stakes moral ambiguity.', 2, true),
  ('Horror', 'horror', 'Atmospheric dread, folklore terror, and unsettling sensory cinema.', 3, true),
  ('Romance', 'romance', 'Intimate portraits of longing, fleeting encounters, and modern love.', 4, true),
  ('Comedy', 'comedy', 'Sharp satire, deadpan absurdity, and warm observational humor.', 5, true),
  ('Sci-Fi', 'sci-fi', 'Speculative worlds and intimate human dilemmas shaped by technology.', 6, true),
  ('Documentary', 'documentary', 'Non-fiction stories capturing real lives, craft, and disappearing landscapes.', 7, true),
  ('Animation', 'animation', 'Hand-drawn, stop-motion, and experimental visual storytelling.', 8, true),
  ('Mystery', 'mystery', 'Slow-burn investigations, hidden truths, and puzzle-box narratives.', 9, false),
  ('Experimental', 'experimental', 'Poetic, form-breaking works crafted for cinema purists.', 10, false),
  ('Crime', 'crime', 'Gritty urban portraits, small-town secrets, and fractured loyalties.', 11, false),
  ('Fantasy', 'fantasy', 'Mythic realism, dream logic, and poetic folklore.', 12, false)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  sort_order = excluded.sort_order,
  is_featured = excluded.is_featured;

-- Backend-configurable subscription plans (prices in INR paise: ₹0 / ₹499 / ₹1,499 monthly)
insert into public.subscription_plans (
  code, name, description,
  monthly_price_paise, yearly_price_paise, currency,
  max_uploads_per_month, max_duration_seconds, max_file_size_bytes,
  max_resolution, analytics_tier, team_seats, has_production_profile,
  features, is_active, sort_order
) values
  (
    'free',
    'Free',
    'Essential studio access for emerging independent filmmakers releasing their first shorts.',
    0,
    0,
    'INR',
    2,
    1800,           -- 30 minutes max
    524288000,      -- 500 MB max
    '1080p',
    'basic',
    1,
    false,
    '[
      "2 film uploads per month",
      "Up to 30 minutes duration per film",
      "500 MB maximum file size",
      "Up to 1080p HD adaptive streaming",
      "Basic audience & view analytics",
      "Public filmmaker profile page"
    ]'::jsonb,
    true,
    1
  ),
  (
    'pro',
    'Pro',
    'Built for active directors, festival circuits, and cinematographers releasing regularly.',
    49900,          -- ₹499 / month
    479000,         -- ₹4,790 / year
    'INR',
    10,
    3600,           -- 60 minutes max
    2147483648,     -- 2 GB max
    '4K',
    'advanced',
    2,
    false,
    '[
      "10 film uploads per month",
      "Up to 60 minutes duration per film",
      "2 GB maximum file size",
      "Up to 4K adaptive HLS streaming",
      "Advanced retention & completion analytics",
      "Priority editorial review queue",
      "Custom WebVTT multi-language subtitles"
    ]'::jsonb,
    true,
    2
  ),
  (
    'studio',
    'Studio',
    'Dedicated infrastructure for production houses, film schools, and indie collectives.',
    149900,         -- ₹1,499 / month
    1439000,        -- ₹14,390 / year
    'INR',
    30,
    5400,           -- 90 minutes max
    5368709120,     -- 5 GB max
    '4K',
    'studio',
    8,
    true,
    '[
      "30 film uploads per month",
      "Up to 90 minutes duration per film",
      "5 GB maximum file size",
      "4K archival-grade HLS streaming",
      "Full Studio analytics & audience cohorts",
      "8 team seats for producers & editors",
      "Verified production company profile",
      "Festival screener & direct support"
    ]'::jsonb,
    true,
    3
  )
on conflict (code) do update set
  name = excluded.name,
  description = excluded.description,
  monthly_price_paise = excluded.monthly_price_paise,
  yearly_price_paise = excluded.yearly_price_paise,
  max_uploads_per_month = excluded.max_uploads_per_month,
  max_duration_seconds = excluded.max_duration_seconds,
  max_file_size_bytes = excluded.max_file_size_bytes,
  max_resolution = excluded.max_resolution,
  analytics_tier = excluded.analytics_tier,
  team_seats = excluded.team_seats,
  has_production_profile = excluded.has_production_profile,
  features = excluded.features,
  sort_order = excluded.sort_order;
