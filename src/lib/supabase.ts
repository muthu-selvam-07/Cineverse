import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabasePublishableKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ?? '';

export const isSupabaseConfigured: boolean = Boolean(
  supabaseUrl &&
    supabasePublishableKey &&
    !supabaseUrl.includes('YOUR_PROJECT_REF') &&
    !supabasePublishableKey.includes('YOUR_SUPABASE')
);

// Use a placeholder origin strictly so imports never crash during unconfigured local preview.
// All auth/DB calls check `isSupabaseConfigured` first and return honest setup messages.
const safeUrl = isSupabaseConfigured ? supabaseUrl : 'https://unconfigured.cineverse.local';
const safeKey = isSupabaseConfigured ? supabasePublishableKey : 'unconfigured-publishable-key';

export const supabase: SupabaseClient = createClient(safeUrl, safeKey, {
  auth: {
    persistSession: isSupabaseConfigured,
    autoRefreshToken: isSupabaseConfigured,
    detectSessionInUrl: isSupabaseConfigured,
  },
});

export const SUPABASE_SETUP_MESSAGE =
  'Supabase is not connected yet. Copy .env.example to .env.local and add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.';

export function ensureSupabaseConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error(SUPABASE_SETUP_MESSAGE);
  }
}

export async function uploadStorageAsset(
  bucket: 'posters' | 'thumbnails' | 'avatars' | 'subtitles',
  userId: string,
  file: File,
  prefix = 'asset'
): Promise<{ publicUrl: string; path: string }> {
  ensureSupabaseConfigured();
  const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  const filePath = `${userId}/${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await supabase.storage.from(bucket).upload(filePath, file, {
    cacheControl: '3600',
    upsert: true,
    contentType: file.type || undefined,
  });

  if (error) {
    throw new Error(`Upload to "${bucket}" failed: ${error.message}`);
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
  return { publicUrl: data.publicUrl, path: filePath };
}
