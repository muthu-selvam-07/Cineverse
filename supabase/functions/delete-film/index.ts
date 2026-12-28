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
  const { data: film, error: findErr } = await admin
    .from('films')
    .select('id, title, owner_user_id, creator_id, poster_path, thumbnail_path, video_provider, video_upload_id, video_asset_id')
    .eq('id', filmId)
    .maybeSingle();

  if (findErr || !film) {
    return jsonResponse({ error: 'Film not found.' }, 404);
  }

  // Verify ownership OR verified admin role (never client-supplied role!)
  const { data: adminRow } = await admin
    .from('admin_roles')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (film.owner_user_id !== user.id && !adminRow) {
    return jsonResponse({ error: 'You do not have permission to delete this film.' }, 403);
  }

  let muxDeleteWarning: string | null = null;
  if (film.video_provider === 'mux') {
    const muxId = Deno.env.get('MUX_TOKEN_ID')?.trim();
    const muxSecret = Deno.env.get('MUX_TOKEN_SECRET')?.trim();
    if (muxId && muxSecret) {
      const muxAuth = `Basic ${btoa(`${muxId}:${muxSecret}`)}`;
      try {
        if (film.video_asset_id) {
          const res = await fetch(`https://api.mux.com/video/v1/assets/${film.video_asset_id}`, {
            method: 'DELETE',
            headers: { Authorization: muxAuth },
          });
          if (!res.ok && res.status !== 404) {
            muxDeleteWarning = `Mux cleanup returned HTTP ${res.status}`;
          }
        } else if (film.video_upload_id) {
          await fetch(`https://api.mux.com/video/v1/uploads/${film.video_upload_id}/cancel`, {
            method: 'PUT',
            headers: { Authorization: muxAuth },
          }).catch(() => null);
        }
      } catch {
        muxDeleteWarning = 'Mux asset cleanup timed out; database record removed.';
      }
    }
  } else if (film.video_provider === 'cloudflare_stream' && film.video_asset_id) {
    const cfAccountId = Deno.env.get('CLOUDFLARE_ACCOUNT_ID')?.trim();
    const cfToken = Deno.env.get('CLOUDFLARE_STREAM_API_TOKEN')?.trim();
    if (cfAccountId && cfToken) {
      await fetch(`https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/stream/${film.video_asset_id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${cfToken}` },
      }).catch(() => null);
    }
  }

  if (film.poster_path) {
    await admin.storage.from('posters').remove([film.poster_path]).catch(() => null);
  }
  if (film.thumbnail_path) {
    await admin.storage.from('thumbnails').remove([film.thumbnail_path]).catch(() => null);
  }

  const { error: delErr } = await admin.from('films').delete().eq('id', film.id);
  if (delErr) {
    return jsonResponse({ error: 'Failed to delete film record. Please try again.' }, 500);
  }

  // Recompute creator storage quota immediately in upload_quotas
  await admin.rpc('get_creator_quota_summary').catch(() => null);

  if (adminRow) {
    await admin.from('moderation_logs').insert({
      admin_user_id: user.id,
      action: 'film_deleted',
      target_type: 'film',
      target_id: film.id,
      reason: 'Deleted by owner admin',
      metadata: { title: film.title, muxDeleteWarning },
    });
  }

  return jsonResponse({ ok: true, warning: muxDeleteWarning });
});
