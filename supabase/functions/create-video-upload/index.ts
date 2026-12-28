import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { createServiceClient, requireAuthenticatedUser } from '../_shared/clients.ts';

interface UploadRequestBody {
  filmId: string;
  fileSizeBytes: number;
  durationSeconds: number;
  title?: string;
  mimeType?: string;
}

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

  let body: UploadRequestBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const filmId = typeof body.filmId === 'string' ? body.filmId.trim() : '';
  const fileSizeBytes = Math.round(Number(body.fileSizeBytes));
  const durationSeconds = Math.round(Number(body.durationSeconds));

  if (!filmId) {
    return jsonResponse({ error: 'Draft film ID is required before uploading a video.' }, 400);
  }
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
    return jsonResponse({ error: 'Please select a valid video file.' }, 400);
  }
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return jsonResponse({ error: 'Could not determine video duration. Please choose another file.' }, 400);
  }

  const admin = createServiceClient();

  const { data: profile } = await admin
    .from('profiles')
    .select('is_suspended, suspended_reason')
    .eq('id', user.id)
    .maybeSingle();

  if (profile?.is_suspended) {
    return jsonResponse(
      { error: 'Your account is currently suspended and cannot upload videos.' },
      403
    );
  }

  const { data: settings } = await admin
    .from('platform_settings')
    .select('creator_platform_enabled')
    .eq('id', 1)
    .maybeSingle();

  if (settings && settings.creator_platform_enabled === false) {
    return jsonResponse(
      { error: 'Video uploads are temporarily paused for platform maintenance.' },
      503
    );
  }

  const { data: creator, error: creatorErr } = await admin
    .from('creator_profiles')
    .select('id, display_name')
    .eq('user_id', user.id)
    .maybeSingle();

  if (creatorErr || !creator) {
    return jsonResponse({ error: 'Complete your creator profile before uploading films.' }, 403);
  }

  const { data: film, error: filmErr } = await admin
    .from('films')
    .select('id, owner_user_id, title, video_provider, video_upload_id, video_asset_id, status')
    .eq('id', filmId)
    .maybeSingle();

  if (filmErr || !film) {
    return jsonResponse({ error: 'Film draft not found.' }, 404);
  }
  if (film.owner_user_id !== user.id) {
    return jsonResponse({ error: 'You do not have permission to upload video to this film.' }, 403);
  }
  if (film.status === 'removed') {
    return jsonResponse({ error: 'This film was removed by moderation and cannot be updated.' }, 403);
  }

  // Atomic server-side quota reservation (20 min per video, 200 MB total creator storage, unlimited video count)
  const { data: quotaCheck, error: quotaErr } = await admin.rpc('reserve_creator_video_quota', {
    p_creator_id: creator.id,
    p_film_id: film.id,
    p_file_size_bytes: fileSizeBytes,
    p_duration_seconds: durationSeconds,
  });

  if (quotaErr) {
    return jsonResponse({ error: 'Unable to verify your storage quota. Please try again.' }, 500);
  }

  const reservation = quotaCheck as {
    ok: boolean;
    code?: string;
    error?: string;
    storage_used_bytes?: number;
    storage_remaining_bytes?: number;
    storage_limit_bytes?: number;
  };

  if (!reservation?.ok) {
    return jsonResponse(
      {
        error:
          reservation?.error ||
          'Your 200 MB storage limit is full. Delete an existing video to upload a new one.',
        code: reservation?.code ?? 'STORAGE_LIMIT_EXCEEDED',
        storage_used_bytes: reservation?.storage_used_bytes,
        storage_remaining_bytes: reservation?.storage_remaining_bytes,
        storage_limit_bytes: reservation?.storage_limit_bytes,
      },
      422
    );
  }

  const releaseReservation = async () => {
    await admin
      .from('films')
      .update({
        quota_status: 'released',
        reserved_bytes: 0,
        reservation_expires_at: null,
        processing_status: 'awaiting_upload',
      })
      .eq('id', film.id);
  };

  const preferred = (Deno.env.get('VIDEO_PROVIDER') ?? '').trim().toLowerCase();
  const muxTokenId = Deno.env.get('MUX_TOKEN_ID')?.trim() ?? '';
  const muxTokenSecret = Deno.env.get('MUX_TOKEN_SECRET')?.trim() ?? '';
  const cfAccountId = Deno.env.get('CLOUDFLARE_ACCOUNT_ID')?.trim() ?? '';
  const cfApiToken = Deno.env.get('CLOUDFLARE_STREAM_API_TOKEN')?.trim() ?? '';
  const cfSubdomain = Deno.env.get('CLOUDFLARE_STREAM_CUSTOMER_SUBDOMAIN')?.trim() ?? '';

  const muxConfigured = muxTokenId.length > 0 && muxTokenSecret.length > 0;
  const cfConfigured = cfAccountId.length > 0 && cfApiToken.length > 0;

  let activeProvider: 'mux' | 'cloudflare_stream' | null = null;
  if (preferred === 'mux' && muxConfigured) activeProvider = 'mux';
  else if (preferred === 'cloudflare_stream' && cfConfigured) activeProvider = 'cloudflare_stream';
  else if (muxConfigured) activeProvider = 'mux';
  else if (cfConfigured) activeProvider = 'cloudflare_stream';

  if (!activeProvider) {
    await releaseReservation();
    return jsonResponse(
      {
        error: 'Video hosting is not configured right now. Please contact support.',
        code: 'VIDEO_PROVIDER_NOT_CONFIGURED',
      },
      503
    );
  }

  try {
    if (activeProvider === 'mux') {
      const muxAuth = `Basic ${btoa(`${muxTokenId}:${muxTokenSecret}`)}`;

      // Clean up any prior abandoned upload or asset on this same draft
      if (film.video_provider === 'mux') {
        if (film.video_asset_id) {
          await fetch(`https://api.mux.com/video/v1/assets/${film.video_asset_id}`, {
            method: 'DELETE',
            headers: { Authorization: muxAuth },
          }).catch(() => null);
        } else if (film.video_upload_id) {
          await fetch(`https://api.mux.com/video/v1/uploads/${film.video_upload_id}/cancel`, {
            method: 'PUT',
            headers: { Authorization: muxAuth },
          }).catch(() => null);
        }
      }

      const configuredOrigin = Deno.env.get('APP_ORIGIN')?.trim() || '';
      const requestOrigin = req.headers.get('Origin')?.trim() || '';
      const isLocalOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(requestOrigin);
      const corsOrigin =
        isLocalOrigin || (configuredOrigin && requestOrigin === configuredOrigin)
          ? requestOrigin
          : configuredOrigin || '*';

      const muxRes = await fetch('https://api.mux.com/video/v1/uploads', {
        method: 'POST',
        headers: { Authorization: muxAuth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cors_origin: corsOrigin,
          timeout: 3600,
          new_asset_settings: {
            playback_policies: ['public'],
            video_quality: 'basic',
            passthrough: JSON.stringify({
              film_id: film.id,
              creator_id: creator.id,
              user_id: user.id,
              title: (body.title ?? film.title ?? '').slice(0, 100),
            }),
          },
        }),
      });

      const muxJson = await muxRes.json().catch(() => null);
      if (!muxRes.ok || !muxJson?.data?.url || !muxJson?.data?.id) {
        await releaseReservation();
        return jsonResponse(
          { error: 'Unable to start video upload right now. Please try again in a moment.' },
          502
        );
      }

      const uploadId = String(muxJson.data.id);

      const { error: saveErr } = await admin
        .from('films')
        .update({
          video_provider: 'mux',
          video_upload_id: uploadId,
          video_asset_id: null,
          video_playback_id: null,
          hls_playback_url: null,
          file_size_bytes: fileSizeBytes,
          duration_seconds: durationSeconds,
          processing_status: 'uploading',
          processing_error: null,
          video_processing_progress: 0,
        })
        .eq('id', film.id);

      if (saveErr) {
        await releaseReservation();
        return jsonResponse({ error: 'Could not save upload session. Please try again.' }, 500);
      }

      await admin.from('user_activity').insert({
        user_id: user.id,
        event_type: 'upload',
        metadata: { film_id: film.id, bytes: fileSizeBytes },
      });

      return jsonResponse({
        provider: 'mux',
        method: 'PUT_BINARY',
        filmId: film.id,
        uploadUrl: String(muxJson.data.url),
        uploadId,
        assetId: uploadId,
        playbackId: null,
        hlsPlaybackUrl: null,
        storageRemainingBytes: reservation.storage_remaining_bytes,
      });
    }

    // Cloudflare Stream direct upload fallback
    if (film.video_provider === 'cloudflare_stream' && film.video_asset_id) {
      await fetch(`https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/stream/${film.video_asset_id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${cfApiToken}` },
      }).catch(() => null);
    }

    const cfRes = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/stream/direct_upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfApiToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        maxDurationSeconds: Math.min(1200, Math.max(60, Math.ceil(durationSeconds) + 60)),
        expiry: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        creator: creator.id,
        requireSignedURLs: false,
        meta: {
          title: (body.title ?? film.title ?? 'Untitled Short Film').slice(0, 120),
          film_id: film.id,
          creator_id: creator.id,
          user_id: user.id,
        },
      }),
    });

    const cfJson = await cfRes.json().catch(() => null);
    if (!cfRes.ok || !cfJson?.success || !cfJson?.result?.uploadURL || !cfJson?.result?.uid) {
      await releaseReservation();
      return jsonResponse({ error: 'Unable to start video upload right now. Please try again.' }, 502);
    }

    const uid = String(cfJson.result.uid);
    const hlsPlaybackUrl = cfSubdomain
      ? `https://${cfSubdomain}.cloudflarestream.com/${uid}/manifest/video.m3u8`
      : `https://videodelivery.net/${uid}/manifest/video.m3u8`;

    const { error: saveErr } = await admin
      .from('films')
      .update({
        video_provider: 'cloudflare_stream',
        video_upload_id: uid,
        video_asset_id: uid,
        video_playback_id: uid,
        hls_playback_url: hlsPlaybackUrl,
        file_size_bytes: fileSizeBytes,
        duration_seconds: durationSeconds,
        processing_status: 'uploading',
        processing_error: null,
        video_processing_progress: 0,
      })
      .eq('id', film.id);

    if (saveErr) {
      await releaseReservation();
      return jsonResponse({ error: 'Could not save upload session. Please try again.' }, 500);
    }

    return jsonResponse({
      provider: 'cloudflare_stream',
      method: 'POST_MULTIPART',
      filmId: film.id,
      uploadUrl: String(cfJson.result.uploadURL),
      uploadId: uid,
      assetId: uid,
      playbackId: uid,
      hlsPlaybackUrl,
      storageRemainingBytes: reservation.storage_remaining_bytes,
    });
  } catch {
    await releaseReservation();
    return jsonResponse({ error: 'Unexpected error while preparing your video upload.' }, 502);
  }
});
