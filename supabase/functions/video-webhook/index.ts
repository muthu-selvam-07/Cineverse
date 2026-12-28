import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { jsonResponse } from '../_shared/cors.ts';
import { createServiceClient, hmacSha256Hex, timingSafeEqualHex } from '../_shared/clients.ts';

function isFilmMetadataComplete(film: Record<string, unknown>): boolean {
  const title = String(film.title ?? '').trim();
  const desc = String(film.description ?? '').trim();
  const director = String(film.director ?? '').trim();
  const country = String(film.country ?? '').trim();
  return (
    title.length > 0 &&
    title !== 'Untitled Draft' &&
    desc.length >= 20 &&
    !desc.startsWith('Draft submission pending') &&
    director.length > 0 &&
    country.length > 0 &&
    Boolean(film.language_id) &&
    Boolean(film.genre_id) &&
    Boolean(film.copyright_confirmed)
  );
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const rawBody = await req.text();
  const admin = createServiceClient();

  const muxSig = req.headers.get('Mux-Signature');
  const cfSig = req.headers.get('Webhook-Signature');

  if (muxSig) {
    const muxWebhookSecret = Deno.env.get('MUX_WEBHOOK_SECRET')?.trim() ?? '';
    if (!muxWebhookSecret) {
      return jsonResponse({ error: 'MUX_WEBHOOK_SECRET is not configured on the server.' }, 503);
    }
    let timestamp = '';
    const v1Signatures: string[] = [];
    for (const seg of muxSig.split(',')) {
      const [k, ...rest] = seg.trim().split('=');
      const key = k.trim();
      const val = rest.join('=').trim();
      if (key === 't') timestamp = val;
      if (key === 'v1' && val) v1Signatures.push(val.toLowerCase());
    }
    if (!timestamp || v1Signatures.length === 0) {
      return jsonResponse({ error: 'Malformed Mux-Signature header.' }, 401);
    }
    const tsNum = Number(timestamp);
    if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 600) {
      return jsonResponse({ error: 'Mux webhook timestamp outside allowed tolerance.' }, 401);
    }
    const expected = await hmacSha256Hex(muxWebhookSecret, `${timestamp}.${rawBody}`);
    const matched = v1Signatures.some((sig) => timingSafeEqualHex(expected, sig));
    if (!matched) {
      return jsonResponse({ error: 'Invalid Mux webhook signature.' }, 401);
    }

    let event: Record<string, unknown>;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: 'Invalid JSON Mux webhook payload.' }, 400);
    }

    const eventType = String(event.type ?? '');
    const data = (event.data as Record<string, unknown> | undefined) ?? {};

    const { data: settings } = await admin
      .from('platform_settings')
      .select('auto_approve_films, max_video_duration_seconds')
      .eq('id', 1)
      .maybeSingle();

    const autoApprove = settings?.auto_approve_films ?? true;
    const maxDuration = Number(settings?.max_video_duration_seconds ?? 1200);

    const findFilm = async (uploadId: string | null, assetId: string | null) => {
      if (uploadId) {
        const { data: f } = await admin
          .from('films')
          .select('*')
          .or(`video_upload_id.eq.${uploadId},video_asset_id.eq.${uploadId}`)
          .maybeSingle();
        if (f) return f;
      }
      if (assetId) {
        const { data: f } = await admin.from('films').select('*').eq('video_asset_id', assetId).maybeSingle();
        if (f) return f;
      }
      if (typeof data.passthrough === 'string') {
        try {
          const parsed = JSON.parse(data.passthrough) as { film_id?: string };
          if (parsed.film_id) {
            const { data: f } = await admin.from('films').select('*').eq('id', parsed.film_id).maybeSingle();
            if (f) return f;
          }
        } catch {
          // ignore
        }
      }
      return null;
    };

    if (eventType === 'video.upload.asset_created') {
      const uploadId = data.id ? String(data.id) : null;
      const assetId = data.asset_id ? String(data.asset_id) : null;
      const film = await findFilm(uploadId, assetId);
      if (film && assetId) {
        await admin
          .from('films')
          .update({
            video_asset_id: assetId,
            processing_status: 'processing',
            video_processing_progress: 30,
            video_uploaded_at: film.video_uploaded_at || new Date().toISOString(),
            processing_error: null,
          })
          .eq('id', film.id);
      }
    } else if (eventType === 'video.upload.errored' || eventType === 'video.upload.cancelled') {
      const uploadId = data.id ? String(data.id) : null;
      const film = await findFilm(uploadId, null);
      if (film) {
        const errObj = (data.error as Record<string, unknown> | undefined) ?? {};
        await admin
          .from('films')
          .update({
            processing_status: 'failed',
            processing_error: String(errObj.message ?? `Upload ${eventType.split('.').pop()}.`),
            quota_status: 'released',
            reserved_bytes: 0,
            reservation_expires_at: null,
          })
          .eq('id', film.id);
      }
    } else if (eventType === 'video.asset.ready') {
      const uploadId = data.upload_id ? String(data.upload_id) : null;
      const assetId = data.id ? String(data.id) : null;
      const playbackIds = Array.isArray(data.playback_ids) ? (data.playback_ids as Array<{ id?: string }>) : [];
      const playbackId = playbackIds[0]?.id ? String(playbackIds[0].id) : null;
      const hlsUrl = playbackId ? `https://stream.mux.com/${playbackId}.m3u8` : null;
      const actualDuration = data.duration && Number(data.duration) > 0 ? Math.round(Number(data.duration)) : 0;

      const film = await findFilm(uploadId, assetId);
      if (film && playbackId) {
        if (actualDuration > maxDuration) {
          const muxTokenId = Deno.env.get('MUX_TOKEN_ID')?.trim() ?? '';
          const muxTokenSecret = Deno.env.get('MUX_TOKEN_SECRET')?.trim() ?? '';
          if (muxTokenId && muxTokenSecret && assetId) {
            await fetch(`https://api.mux.com/video/v1/assets/${assetId}`, {
              method: 'DELETE',
              headers: { Authorization: `Basic ${btoa(`${muxTokenId}:${muxTokenSecret}`)}` },
            }).catch(() => null);
          }
          await admin
            .from('films')
            .update({
              processing_status: 'failed',
              processing_error: `Video duration (${Math.round(actualDuration / 60)} min) exceeds the ${Math.round(maxDuration / 60)}-minute maximum limit.`,
              video_asset_id: null,
              video_playback_id: null,
              hls_playback_url: null,
              quota_status: 'released',
              reserved_bytes: 0,
              reservation_expires_at: null,
            })
            .eq('id', film.id);
          return jsonResponse({ ok: true, provider: 'mux', eventType, rejected: 'duration_exceeded' });
        }

        const updates: Record<string, unknown> = {
          video_asset_id: assetId ?? undefined,
          video_playback_id: playbackId,
          hls_playback_url: hlsUrl,
          processing_status: 'ready',
          video_processing_progress: 100,
          video_uploaded_at: film.video_uploaded_at || new Date().toISOString(),
          processing_error: null,
          quota_status: 'committed',
          reserved_bytes: 0,
          reservation_expires_at: null,
        };
        if (actualDuration > 0) updates.duration_seconds = actualDuration;

        // Auto-approve & publish ONLY when video verified ready, metadata complete, copyright confirmed, and not removed
        if (
          autoApprove &&
          film.status !== 'removed' &&
          film.status !== 'approved' &&
          isFilmMetadataComplete(film as Record<string, unknown>)
        ) {
          updates.status = 'approved';
          updates.auto_approved = true;
          updates.published_at = film.published_at || new Date().toISOString();
        }

        await admin.from('films').update(updates).eq('id', film.id);

        if (film.processing_status !== 'ready' && updates.status !== 'approved') {
          await admin.from('notifications').insert({
            user_id: film.owner_user_id,
            audience: 'creator',
            type: 'video_ready',
            title: 'Video Processing Complete',
            message: `"${film.title}" finished processing and is ready to publish.`,
            link_path: `/creator/upload?filmId=${film.id}`,
          });
        }
      }
    } else if (eventType === 'video.asset.errored') {
      const uploadId = data.upload_id ? String(data.upload_id) : null;
      const assetId = data.id ? String(data.id) : null;
      const film = await findFilm(uploadId, assetId);
      if (film) {
        const errorsObj = (data.errors as { messages?: string[] } | undefined) ?? {};
        const errMsg = String(errorsObj.messages?.join('; ') ?? 'Video processing failed');
        await admin
          .from('films')
          .update({
            processing_status: 'failed',
            processing_error: errMsg,
            quota_status: 'released',
            reserved_bytes: 0,
            reservation_expires_at: null,
          })
          .eq('id', film.id);

        if (film.processing_status !== 'failed') {
          await admin.from('notifications').insert({
            user_id: film.owner_user_id,
            audience: 'creator',
            type: 'video_failed',
            title: 'Video Processing Failed',
            message: `"${film.title}" could not be processed. Please upload a valid video file.`,
            link_path: `/creator/upload?filmId=${film.id}`,
          });
        }
      }
    }

    return jsonResponse({ ok: true, provider: 'mux', eventType });
  }

  // Cloudflare Stream webhook path preserved
  if (cfSig) {
    const cfWebhookSecret = Deno.env.get('CLOUDFLARE_STREAM_WEBHOOK_SECRET')?.trim() ?? '';
    if (!cfWebhookSecret) return jsonResponse({ error: 'CLOUDFLARE_STREAM_WEBHOOK_SECRET is not configured.' }, 503);
    const parts = Object.fromEntries(cfSig.split(',').map((s) => { const [k, ...r] = s.trim().split('='); return [k.trim(), r.join('=').trim()]; }));
    if (!parts.time || !parts.sig1) return jsonResponse({ error: 'Malformed signature header.' }, 401);
    const expected = await hmacSha256Hex(cfWebhookSecret, `${parts.time}.${rawBody}`);
    if (!timingSafeEqualHex(expected, parts.sig1.toLowerCase())) return jsonResponse({ error: 'Invalid webhook signature.' }, 401);
    const payload = JSON.parse(rawBody);
    const uid = String(payload.uid ?? '');
    if (!uid) return jsonResponse({ ok: true, ignored: true });
    const ready = Boolean(payload.readyToStream);
    const state = String(payload.status?.state ?? '').toLowerCase();
    const processingStatus = ready || state === 'ready' ? 'ready' : state === 'error' ? 'failed' : state === 'pendingupload' ? 'uploading' : 'processing';
    const { data: existing } = await admin.from('films').select('*').eq('video_asset_id', uid).maybeSingle();
    if (!existing) return jsonResponse({ ok: true, ignored: true });
    const updates: Record<string, unknown> = { processing_status: processingStatus, video_processing_progress: ready ? 100 : 50 };
    if (processingStatus === 'ready') {
      updates.quota_status = 'committed';
      updates.reserved_bytes = 0;
      updates.reservation_expires_at = null;
      if (existing.status !== 'removed' && existing.status !== 'approved' && isFilmMetadataComplete(existing as Record<string, unknown>)) {
        updates.status = 'approved';
        updates.auto_approved = true;
        updates.published_at = existing.published_at || new Date().toISOString();
      }
    } else if (processingStatus === 'failed') {
      updates.quota_status = 'released';
      updates.reserved_bytes = 0;
      updates.reservation_expires_at = null;
    }
    await admin.from('films').update(updates).eq('id', existing.id);
    return jsonResponse({ ok: true, provider: 'cloudflare_stream', status: processingStatus });
  }

  return jsonResponse({ error: 'Unrecognized webhook signature header.' }, 400);
});
