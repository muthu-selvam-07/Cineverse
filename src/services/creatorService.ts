import { ensureSupabaseConfigured, isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  CreatorAnalytics,
  CreatorProfile,
  FilmWithRelations,
  NotificationItem,
  PaymentRecord,
  QuotaSummary,
  SubscriptionPlan,
} from '../types/database';

const CREATOR_FILM_SELECT = `
  *,
  language:languages(id, name, slug, native_name),
  genre:genres(id, name, slug)
`;

export async function fetchCreatorFilms(userId: string): Promise<FilmWithRelations[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('films')
    .select(CREATOR_FILM_SELECT)
    .eq('owner_user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data as FilmWithRelations[] | null) ?? [];
}

export async function fetchCreatorQuotaSummary(): Promise<QuotaSummary | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.rpc('get_creator_quota_summary');
  if (error) throw new Error(error.message);
  return (data as QuotaSummary | null) ?? null;
}

export async function fetchCreatorAnalytics(days = 30): Promise<CreatorAnalytics | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.rpc('get_creator_analytics', { p_days: days });
  if (error) throw new Error(error.message);
  return (data as CreatorAnalytics | null) ?? null;
}

export async function fetchCreatorNotifications(userId: string): Promise<NotificationItem[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .eq('audience', 'creator')
    .order('created_at', { ascending: false })
    .limit(25);
  if (error) throw new Error(error.message);
  return (data as NotificationItem[] | null) ?? [];
}

export async function fetchSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('subscription_plans')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });
  if (error) throw new Error(error.message);
  return (data as SubscriptionPlan[] | null) ?? [];
}

export async function fetchCreatorPayments(userId: string): Promise<PaymentRecord[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('payments')
    .select('*, plan:subscription_plans(name, code)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(25);
  if (error) throw new Error(error.message);
  return (data as PaymentRecord[] | null) ?? [];
}

export async function createFilmRecord(payload: Record<string, unknown>): Promise<FilmWithRelations> {
  ensureSupabaseConfigured();
  const { data, error } = await supabase
    .from('films')
    .insert(payload)
    .select(CREATOR_FILM_SELECT)
    .single();
  if (error) throw new Error(error.message);
  return data as FilmWithRelations;
}

export async function updateFilmRecord(
  filmId: string,
  payload: Record<string, unknown>
): Promise<FilmWithRelations> {
  ensureSupabaseConfigured();
  const { data, error } = await supabase
    .from('films')
    .update(payload)
    .eq('id', filmId)
    .select(CREATOR_FILM_SELECT)
    .single();
  if (error) throw new Error(error.message);
  return data as FilmWithRelations;
}

export async function publishCreatorFilm(filmId: string): Promise<{
  ok: boolean;
  published: boolean;
  film: { id: string; status: string; auto_approved: boolean; published_at: string | null };
}> {
  ensureSupabaseConfigured();
  const { data, error } = await supabase.functions.invoke('publish-film', {
    body: { filmId },
  });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    let msg = error.message;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const body = await ctx.json();
        if (body?.error) msg = String(body.error);
      } catch {
        // ignore
      }
    }
    throw new Error(msg);
  }
  return data as {
    ok: boolean;
    published: boolean;
    film: { id: string; status: string; auto_approved: boolean; published_at: string | null };
  };
}

export async function deleteCreatorFilm(filmId: string): Promise<void> {
  ensureSupabaseConfigured();
  const { error: fnError } = await supabase.functions.invoke('delete-film', {
    body: { filmId },
  });
  if (fnError) {
    // Surface clear error instead of leaving Mux asset orphaned silently
    const ctx = (fnError as { context?: Response }).context;
    let msg = fnError.message;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const body = await ctx.json();
        if (body?.error) msg = String(body.error);
      } catch {
        // ignore
      }
    }
    throw new Error(msg || 'Could not delete this film. Please try again.');
  }
}

export async function updateCreatorProfile(
  creatorId: string,
  payload: Partial<Pick<CreatorProfile, 'display_name' | 'bio' | 'country' | 'state' | 'city' | 'company_name' | 'website_url' | 'social_links' | 'avatar_url' | 'banner_url'>>
): Promise<CreatorProfile> {
  ensureSupabaseConfigured();
  const { data, error } = await supabase
    .from('creator_profiles')
    .update(payload)
    .eq('id', creatorId)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as CreatorProfile;
}
