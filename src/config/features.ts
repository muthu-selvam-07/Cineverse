import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface PlatformSettings {
  subscriptions_enabled: boolean;
  auto_approve_films: boolean;
  max_video_duration_seconds: number;
  max_creator_storage_bytes: number;
  active_user_window_days: number;
  viewer_platform_enabled: boolean;
  creator_platform_enabled: boolean;
  maintenance_message: string | null;
}

// Defaults used before remote fetch or when disconnected.
// Toggle subscriptions live from the Owner Admin Settings panel (platform_settings table).
export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  subscriptions_enabled: false,
  auto_approve_films: true,
  max_video_duration_seconds: 20 * 60, // 20 minutes
  max_creator_storage_bytes: 200 * 1024 * 1024, // 200 MB
  active_user_window_days: 7,
  viewer_platform_enabled: true,
  creator_platform_enabled: true,
  maintenance_message: null,
};

export const STORAGE_FULL_MESSAGE =
  'Your 200 MB storage limit is full. Delete an existing video to upload a new one.';

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  if (!isSupabaseConfigured) return DEFAULT_PLATFORM_SETTINGS;
  const { data, error } = await supabase
    .from('platform_settings')
    .select(
      'subscriptions_enabled, auto_approve_films, max_video_duration_seconds, max_creator_storage_bytes, active_user_window_days, viewer_platform_enabled, creator_platform_enabled, maintenance_message'
    )
    .eq('id', 1)
    .maybeSingle();

  if (error || !data) return DEFAULT_PLATFORM_SETTINGS;
  return {
    ...DEFAULT_PLATFORM_SETTINGS,
    ...(data as Partial<PlatformSettings>),
  };
}
