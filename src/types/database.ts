export type UserRole = 'viewer' | 'creator' | 'admin';

export type FilmStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'removed';

export type ProcessingStatus =
  | 'awaiting_upload'
  | 'uploading'
  | 'processing'
  | 'ready'
  | 'failed';

export type VideoProvider = 'cloudflare_stream' | 'mux' | 'external_hls';

export type AgeRating = 'U' | 'U/A 7+' | 'U/A 13+' | 'U/A 16+' | 'A';

export type BillingCycle = 'monthly' | 'yearly';

export interface Language {
  id: string;
  name: string;
  slug: string;
  native_name: string | null;
  iso_code: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface Genre {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  is_featured: boolean;
}

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  country: string | null;
  state: string | null;
  city: string | null;
  preferred_language_id: string | null;
  email_notifications: boolean;
  last_active_at?: string;
  is_suspended?: boolean;
  suspended_at?: string | null;
  suspended_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreatorProfile {
  id: string;
  user_id: string;
  display_name: string;
  slug: string;
  avatar_url: string | null;
  banner_url: string | null;
  bio: string | null;
  country: string | null;
  state: string | null;
  city: string | null;
  company_name: string | null;
  website_url: string | null;
  social_links: Record<string, string>;
  is_verified: boolean;
  followers_count: number;
  films_count: number;
  created_at: string;
  updated_at: string;
}

export interface CastCrewMember {
  name: string;
  role: string;
}

export interface SubtitleTrack {
  language: string;
  code: string;
  url: string;
  path?: string;
}

export interface Film {
  id: string;
  creator_id: string;
  owner_user_id: string;
  title: string;
  slug: string;
  tagline: string | null;
  description: string;
  director: string;
  writer: string | null;
  cinematographer: string | null;
  editor: string | null;
  music_composer: string | null;
  cast_crew: CastCrewMember[];
  language_id: string;
  genre_id: string;
  secondary_genre_ids: string[];
  country: string;
  state: string | null;
  city: string | null;
  release_year: number;
  duration_seconds: number;
  age_rating: AgeRating;
  poster_url: string | null;
  poster_path: string | null;
  thumbnail_url: string | null;
  thumbnail_path: string | null;
  video_provider: VideoProvider;
  video_upload_id: string | null;
  video_asset_id: string | null;
  video_playback_id: string | null;
  hls_playback_url: string | null;
  file_size_bytes: number | null;
  resolution_label: string;
  aspect_ratio: string;
  processing_status: ProcessingStatus;
  processing_error: string | null;
  video_uploaded_at: string | null;
  video_processing_progress: number;
  subtitles: SubtitleTrack[];
  has_subtitles: boolean;
  awards: string[];
  is_award_winning: boolean;
  is_featured_hero: boolean;
  status: FilmStatus;
  rejection_reason: string | null;
  copyright_confirmed: boolean;
  copyright_confirmed_at: string | null;
  views_count: number;
  unique_viewers_count: number;
  watch_time_seconds: number;
  completed_views_count?: number;
  likes_count: number;
  comments_count: number;
  avg_rating: number;
  ratings_count: number;
  completion_rate: number;
  reserved_bytes?: number;
  quota_status?: 'none' | 'reserved' | 'committed' | 'released';
  auto_approved?: boolean;
  removed_at?: string | null;
  removed_reason?: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FilmWithRelations extends Film {
  language?: Pick<Language, 'id' | 'name' | 'slug' | 'native_name'> | null;
  genre?: Pick<Genre, 'id' | 'name' | 'slug'> | null;
  creator?: Pick<
    CreatorProfile,
    'id' | 'display_name' | 'slug' | 'avatar_url' | 'is_verified' | 'city' | 'country' | 'followers_count'
  > | null;
}

export interface WatchHistoryItem {
  id: string;
  user_id: string;
  film_id: string;
  progress_seconds: number;
  duration_seconds: number;
  completion_percent: number;
  is_completed: boolean;
  last_watched_at: string;
  film?: FilmWithRelations;
}

export interface WatchlistItem {
  id: string;
  user_id: string;
  film_id: string;
  created_at: string;
  film?: FilmWithRelations;
}

export interface CommentItem {
  id: string;
  film_id: string;
  user_id: string;
  parent_id: string | null;
  body: string;
  is_edited: boolean;
  created_at: string;
  updated_at: string;
  author?: {
    id: string;
    display_name: string;
    avatar_url: string | null;
    is_creator: boolean;
  };
}

export interface ReviewItem {
  id: string;
  film_id: string;
  user_id: string;
  rating: number;
  headline: string | null;
  body: string | null;
  created_at: string;
  updated_at: string;
  author?: {
    id: string;
    display_name: string;
    avatar_url: string | null;
    is_creator: boolean;
  };
}

export interface NotificationItem {
  id: string;
  user_id: string;
  audience: 'viewer' | 'creator';
  type: string;
  title: string;
  message: string;
  link_path: string | null;
  is_read: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface SubscriptionPlan {
  id: string;
  code: 'free' | 'pro' | 'studio';
  name: string;
  description: string;
  monthly_price_paise: number;
  yearly_price_paise: number;
  currency: string;
  max_uploads_per_month: number;
  max_duration_seconds: number;
  max_file_size_bytes: number;
  max_resolution: string;
  analytics_tier: 'basic' | 'advanced' | 'studio';
  team_seats: number;
  has_production_profile: boolean;
  features: string[];
  is_active: boolean;
  sort_order: number;
}

export interface SubscriptionRecord {
  id: string;
  user_id: string;
  creator_id: string;
  plan_id: string;
  status: 'active' | 'past_due' | 'cancelled' | 'trialing' | 'pending';
  billing_cycle: BillingCycle;
  provider: 'system' | 'razorpay';
  provider_subscription_id: string | null;
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end: boolean;
}

export interface QuotaSummary {
  creator_id: string;
  plan: SubscriptionPlan;
  subscription: SubscriptionRecord | null;
  storage: {
    used_bytes: number;
    reserved_bytes: number;
    total_bytes: number;
    limit_bytes: number;
    remaining_bytes: number;
    max_duration_seconds: number;
    unlimited_videos: boolean;
  };
  quota: {
    period_month: string;
    uploads_used: number;
    uploads_limit: number;
    uploads_remaining: number;
    bytes_used: number;
  };
}

export interface PaymentRecord {
  id: string;
  user_id: string;
  subscription_id: string | null;
  plan_id: string;
  provider: 'razorpay';
  provider_order_id: string | null;
  provider_payment_id: string | null;
  amount_paise: number;
  currency: string;
  billing_cycle: BillingCycle;
  status: 'created' | 'paid' | 'failed' | 'refunded';
  is_test_mode: boolean;
  receipt: string | null;
  created_at: string;
  plan?: Pick<SubscriptionPlan, 'name' | 'code'> | null;
}

export interface CreatorAnalytics {
  period_days?: number;
  totals: {
    total_views: number;
    unique_viewers: number;
    total_watch_time_seconds: number;
    completed_views?: number;
    avg_watch_duration_seconds: number;
    total_likes: number;
    total_comments: number;
    total_reviews?: number;
    avg_completion_rate: number;
    total_films: number;
    published_films: number;
    pending_films: number;
    rejected_films: number;
    removed_films?: number;
  };
  daily: Array<{
    day: string;
    views: number;
    watch_seconds: number;
    completed_views?: number;
  }>;
  by_film: Array<{
    id: string;
    title: string;
    status: FilmStatus;
    processing_status: ProcessingStatus;
    poster_url: string | null;
    duration_seconds: number;
    file_size_bytes?: number | null;
    views_count: number;
    unique_viewers_count: number;
    watch_time_seconds: number;
    completed_views_count?: number;
    likes_count: number;
    comments_count: number;
    ratings_count?: number;
    avg_rating: number;
    completion_rate: number;
    published_at: string | null;
    created_at: string;
  }>;
}

export interface ExploreFilters {
  query: string;
  searchBy: 'all' | 'title' | 'director';
  language: string;
  genre: string;
  country: string;
  state: string;
  city: string;
  duration: 'all' | 'micro' | 'short' | 'mid' | 'extended';
  year: string;
  sort: 'latest' | 'popular' | 'highest_rated';
}
