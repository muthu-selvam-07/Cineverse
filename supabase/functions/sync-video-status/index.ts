import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { createServiceClient, requireAuthenticatedUser } from '../_shared/clients.ts';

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
  const preflight = handleCors(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const { user, error: authErr } = await requireAuthenticatedUser(req);
  if (authErr || !user) {
    return jsonResponse({ error: authErr ?? 'Unauthorized' }, 401);
  }

  const body = await req.json().catch(() => ({} as { filmId?: string }));
  const filmId = typeof body.filmId === 'string' ? body.filmId.trim() : '';
  if (!filmId) {
    return jsonResponse({ error: 'filmId is required.' }, 400);
  }

  const admin = createServiceClient();
  const { data: film, error: findErr } = await admin
    .from('films')
    .select('*')
    .eq('id', filmId)
    .maybeSingle();

  if (findErr || !film) {
    return jsonResponse({ error: 'Film not found.' }, 404);
  }
  if (film.owner_user_id !== user.id) {
    return jsonResponse({ error: 'You do not have permission to check this film.' }, 403);
  }

  const { data: settings } = await admin
    .from('platform_settings')
    .select('auto_approve_films, max_video_duration_seconds')
    .eq('id', 1)
    .maybeSingle();

  const autoApprove = settings?.auto_approve_films ?? true;
  const maxDuration = Number(settings?.max_video_duration_seconds ?? 1200);

  // ---------------------------------------------------------------------------
  // MUX LIVE STATUS SYNC + AUTO-APPROVAL & STORAGE COMMIT
  // ---------------------------------------------------------------------------
  if (film.video_provider === 'mux') {
    const muxTokenId = Deno.env.get('MUX_TOKEN_ID')?.trim() ?? '';
    const muxTokenSecret = Deno.env.get('MUX_TOKEN_SECRET')?.trim() ?? '';
    if (!muxTokenId || !muxTokenSecret) {
      return jsonResponse({ error: 'Video hosting is not configured on the server.' }, 503);
    }

    const muxAuth = `Basic ${btoa(`${muxTokenId}:${muxTokenSecret}`)}`;
    let assetId: string | null = film.video_asset_id ?? null;
    const uploadId: string | null = film.video_upload_id ?? null;

    if (!assetId && !uploadId) {
      return jsonResponse({
        processing_status: 'awaiting_upload',
        video_upload_id: null,
        video_asset_id: null,
        video_processing_progress: 0,
        ready: false,
        status: film.status,
      });
    }

    if (!assetId && uploadId) {
      const upRes = await fetch(`https://api.mux.com/video/v1/uploads/${uploadId}`, {
        headers: { Authorization: muxAuth },
      });
      const upJson = await upRes.json().catch(() => null);
      if (!upRes.ok || !upJson?.data) {
        return jsonResponse({ error: 'Could not reach video host right now. Please try again.' }, 502);
      }

      const uploadData = upJson.data;
      const uploadStatus = String(uploadData.status ?? '').toLowerCase();

      if (uploadData.asset_id) {
        assetId = String(uploadData.asset_id);
        await admin
          .from('films')
          .update({
            video_asset_id: assetId,
            processing_status: 'processing',
            video_processing_progress: 25,
            video_uploaded_at: film.video_uploaded_at || new Date().toISOString(),
            processing_error: null,
          })
          .eq('id', film.id);
      } else if (uploadStatus === 'errored' || uploadStatus === 'timed_out' || uploadStatus === 'cancelled') {
        const errMsg = uploadData.error?.message || 'Upload did not complete. Please upload your video again.';
        const { data: updated } = await admin
          .from('films')
          .update({
            processing_status: 'failed',
            processing_error: errMsg,
            quota_status: 'released',
            reserved_bytes: 0,
            reservation_expires_at: null,
          })
          .eq('id', film.id)
          .select('id, status, video_upload_id, video_asset_id, video_playback_id, hls_playback_url, processing_status, processing_error, video_processing_progress, duration_seconds, video_uploaded_at, auto_approved')
          .single();
        return jsonResponse({ ...updated, providerState: uploadStatus, ready: false });
      } else {
        const { data: updated } = await admin
          .from('films')
          .update({ processing_status: 'uploading', processing_error: null })
          .eq('id', film.id)
          .select('id, status, video_upload_id, video_asset_id, video_playback_id, hls_playback_url, processing_status, processing_error, video_processing_progress, duration_seconds, video_uploaded_at, auto_approved')
          .single();
        return jsonResponse({ ...updated, providerState: uploadStatus || 'waiting', ready: false });
      }
    }

    const assetRes = await fetch(`https://api.mux.com/video/v1/assets/${assetId}`, {
      headers: { Authorization: muxAuth },
    });
    const assetJson = await assetRes.json().catch(() => null);
    if (!assetRes.ok || !assetJson?.data) {
      return jsonResponse({ error: 'Could not verify video status right now.' }, 502);
    }

    const asset = assetJson.data;
    const statusStr = String(asset.status ?? '').toLowerCase();
    const playbackId: string | null = asset.playback_ids?.[0]?.id ? String(asset.playback_ids[0].id) : null;
    const hlsPlaybackUrl = playbackId ? `https://stream.mux.com/${playbackId}.m3u8` : null;
    const actualDuration = asset.duration && Number(asset.duration) > 0 ? Math.round(Number(asset.duration)) : Number(film.duration_seconds ?? 0);

    // Enforce true decoded 20-minute duration server-side
    if (statusStr === 'ready' && actualDuration > maxDuration) {
      await fetch(`https://api.mux.com/video/v1/assets/${assetId}`, {
        method: 'DELETE',
        headers: { Authorization: muxAuth },
      }).catch(() => null);
      const { data: updated } = await admin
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
        .eq('id', film.id)
        .select('id, status, video_upload_id, video_asset_id, video_playback_id, hls_playback_url, processing_status, processing_error, video_processing_progress, duration_seconds, video_uploaded_at, auto_approved')
        .single();
      return jsonResponse({ ...updated, providerState: 'duration_exceeded', ready: false });
    }

    let processingStatus: 'uploading' | 'processing' | 'ready' | 'failed' = 'processing';
    let progressPct = 50;
    let procError: string | null = null;

    if (statusStr === 'ready' && playbackId) {
      processingStatus = 'ready';
      progressPct = 100;
    } else if (statusStr === 'errored') {
      processingStatus = 'failed';
      progressPct = 0;
      procError = asset.errors?.messages?.join('; ') || 'Video processing failed. Please try a standard MP4 file.';
    } else {
      processingStatus = 'processing';
      progressPct = Number(asset.progress?.progress ?? 50);
      if (!Number.isFinite(progressPct) || progressPct <= 0) progressPct = 40;
      progressPct = Math.min(99, progressPct);
    }

    const updates: Record<string, unknown> = {
      video_asset_id: String(asset.id ?? assetId),
      video_playback_id: playbackId,
      hls_playback_url: hlsPlaybackUrl,
      processing_status: processingStatus,
      video_processing_progress: progressPct,
      processing_error: procError,
    };

    if (actualDuration > 0) updates.duration_seconds = actualDuration;
    if (!film.video_uploaded_at) updates.video_uploaded_at = new Date().toISOString();

    if (processingStatus === 'ready') {
      updates.quota_status = 'committed';
      updates.reservation_expires_at = null;
      updates.reserved_bytes = 0;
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
    } else if (processingStatus === 'failed') {
      updates.quota_status = 'released';
      updates.reservation_expires_at = null;
      updates.reserved_bytes = 0;
    }

    const { data: updated } = await admin
      .from('films')
      .update(updates)
      .eq('id', film.id)
      .select('id, status, video_upload_id, video_asset_id, video_playback_id, hls_playback_url, processing_status, processing_error, video_processing_progress, duration_seconds, video_uploaded_at, auto_approved')
      .single();

    if (processingStatus === 'ready' && film.processing_status !== 'ready' && updated?.status !== 'approved') {
      await admin.from('notifications').insert({
        user_id: film.owner_user_id,
        audience: 'creator',
        type: 'video_ready',
        title: 'Video Ready to Publish',
        message: `"${film.title}" finished processing. Complete your details and publish it live.`,
        link_path: `/creator/upload?filmId=${film.id}`,
      });
    }

    return jsonResponse({ ...updated, providerState: statusStr, ready: processingStatus === 'ready' });
  }

  // Cloudflare Stream fallback sync
  if (!film.video_asset_id) {
    return jsonResponse({ processing_status: 'awaiting_upload', ready: false, status: film.status });
  }
  const cfAccountId = Deno.env.get('CLOUDFLARE_ACCOUNT_ID')?.trim() ?? '';
  const cfApiToken = Deno.env.get('CLOUDFLARE_STREAM_API_TOKEN')?.trim() ?? '';
  if (!cfAccountId || !cfApiToken) {
    return jsonResponse({ error: 'Video hosting is not configured on the server.' }, 503);
  }
  const cfRes = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/stream/${film.video_asset_id}`,
    { headers: { Authorization: `Bearer ${cfApiToken}` } }
  );
  const cfJson = await cfRes.json().catch(() => null);
  if (!cfRes.ok || !cfJson?.success || !cfJson?.result) {
    return jsonResponse({ error: 'Could not verify video status right now.' }, 502);
  }
  const video = cfJson.result;
  const ready = Boolean(video.readyToStream);
  const state = String(video.status?.state ?? '').toLowerCase();
  const processingStatus = ready || state === 'ready' ? 'ready' : state === 'error' ? 'failed' : state === 'pendingupload' ? 'uploading' : 'processing';
  const hlsPlaybackUrl = video.playback?.hls || film.hls_playback_url;
  const updates: Record<string, unknown> = {
    processing_status: processingStatus,
    video_processing_progress: ready ? 100 : Math.min(99, Number(video.status?.pctComplete ?? 40)),
    hls_playback_url: hlsPlaybackUrl,
    processing_error: processingStatus === 'failed' ? 'Video processing failed.' : null,
  };
  if (processingStatus === 'ready') {
    updates.quota_status = 'committed';
    updates.reservation_expires_at = null;
    updates.reserved_bytes = 0;
    if (autoApprove && film.status !== 'removed' && film.status !== 'approved' && isFilmMetadataComplete(film as Record<string, unknown>)) {
      updates.status = 'approved';
      updates.auto_approved = true;
      updates.published_at = film.published_at || new Date().toISOString();
    }
  } else if (processingStatus === 'failed') {
    updates.quota_status = 'released';
    updates.reservation_expires_at = null;
    updates.reserved_bytes = 0;
  }
  const { data: updated } = await admin
    .from('films')
    .update(updates)
    .eq('id', film.id)
    .select('id, status, video_upload_id, video_asset_id, video_playback_id, hls_playback_url, processing_status, processing_error, video_processing_progress, duration_seconds, video_uploaded_at, auto_approved')
    .single();
  return jsonResponse({ ...updated, providerState: state, ready: processingStatus === 'ready' });
});
