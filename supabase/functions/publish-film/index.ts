import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { createServiceClient, requireAuthenticatedUser } from '../_shared/clients.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleCors(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const { user, error: authErr } = await requireAuthenticatedUser(req);
  if (authErr || !user) {
    return jsonResponse({ error: authErr ?? 'Unauthorized' }, 401);
  }

  const { filmId } = await req.json().catch(() => ({ filmId: '' }));
  if (!filmId || typeof filmId !== 'string') {
    return jsonResponse({ error: 'filmId is required.' }, 400);
  }

  const admin = createServiceClient();

  const { data: profile } = await admin
    .from('profiles')
    .select('is_suspended')
    .eq('id', user.id)
    .maybeSingle();

  if (profile?.is_suspended) {
    return jsonResponse({ error: 'Your account is currently suspended and cannot publish films.' }, 403);
  }

  const { data: film, error: findErr } = await admin
    .from('films')
    .select('*')
    .eq('id', filmId)
    .maybeSingle();

  if (findErr || !film) {
    return jsonResponse({ error: 'Film not found.' }, 404);
  }
  if (film.owner_user_id !== user.id) {
    return jsonResponse({ error: 'You do not have permission to publish this film.' }, 403);
  }
  if (film.status === 'removed') {
    return jsonResponse({ error: 'This film was removed by moderation and cannot be republished.' }, 403);
  }

  const { data: settings } = await admin
    .from('platform_settings')
    .select('auto_approve_films, max_video_duration_seconds, max_creator_storage_bytes')
    .eq('id', 1)
    .maybeSingle();

  const autoApprove = settings?.auto_approve_films ?? true;
  const maxDuration = Number(settings?.max_video_duration_seconds ?? 1200);
  const maxStorage = Number(settings?.max_creator_storage_bytes ?? 209715200);

  if (!film.video_asset_id || !film.hls_playback_url || film.processing_status !== 'ready') {
    return jsonResponse(
      { error: 'Please wait until your video finishes processing before publishing.' },
      422
    );
  }
  if (Number(film.duration_seconds) > maxDuration) {
    return jsonResponse(
      { error: `Video duration exceeds the ${Math.round(maxDuration / 60)}-minute maximum per video.` },
      422
    );
  }
  if (!film.copyright_confirmed) {
    return jsonResponse({ error: 'Please confirm copyright ownership before publishing.' }, 422);
  }
  if (
    !String(film.title ?? '').trim() ||
    String(film.description ?? '').trim().length < 20 ||
    !String(film.director ?? '').trim() ||
    !film.language_id ||
    !film.genre_id
  ) {
    return jsonResponse({ error: 'Complete all required film details before publishing.' }, 422);
  }

  // Final storage verification excluding current film
  const { data: allFilms } = await admin
    .from('films')
    .select('id, file_size_bytes, reserved_bytes, quota_status, reservation_expires_at, processing_status, video_asset_id')
    .eq('creator_id', film.creator_id)
    .neq('id', film.id);

  let otherBytes = 0;
  for (const row of allFilms ?? []) {
    if (row.processing_status === 'failed') continue;
    if (row.quota_status === 'committed' && row.video_asset_id) otherBytes += Number(row.file_size_bytes ?? 0);
    else if (row.quota_status === 'reserved' && row.reservation_expires_at && new Date(row.reservation_expires_at) > new Date()) {
      otherBytes += Number(row.reserved_bytes ?? 0);
    }
  }
  if (otherBytes + Number(film.file_size_bytes ?? 0) > maxStorage) {
    return jsonResponse(
      { error: 'Your 200 MB storage limit is full. Delete an existing video to upload a new one.' },
      422
    );
  }

  const nextStatus = autoApprove ? 'approved' : 'pending';
  const updates: Record<string, unknown> = {
    status: nextStatus,
    quota_status: 'committed',
    reserved_bytes: 0,
    reservation_expires_at: null,
  };
  if (nextStatus === 'approved') {
    updates.auto_approved = true;
    updates.published_at = film.published_at || new Date().toISOString();
  }

  const { data: updated, error: updErr } = await admin
    .from('films')
    .update(updates)
    .eq('id', film.id)
    .select('id, title, status, auto_approved, published_at, processing_status, hls_playback_url')
    .single();

  if (updErr) {
    return jsonResponse({ error: 'Could not publish your film right now. Please try again.' }, 500);
  }

  return jsonResponse({ ok: true, film: updated, published: nextStatus === 'approved' });
});
