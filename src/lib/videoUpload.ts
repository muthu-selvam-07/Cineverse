import { ensureSupabaseConfigured, isSupabaseConfigured, supabase } from './supabase';
import type { ProcessingStatus, VideoProvider } from '../types/database';

export interface VideoFileMetadata {
  durationSeconds: number;
  width: number;
  height: number;
  resolutionLabel: string;
  aspectRatio: string;
  fileSizeBytes: number;
}

export interface VideoConfigStatus {
  configured: boolean;
  activeProvider: 'mux' | 'cloudflare_stream' | null;
  primaryProvider: 'mux' | 'cloudflare_stream';
  mux: {
    configured: boolean;
    hasTokenId: boolean;
    hasTokenSecret: boolean;
    hasWebhookSecret: boolean;
  };
  cloudflare: {
    configured: boolean;
    hasAccountId: boolean;
    hasApiToken: boolean;
    hasCustomerSubdomain: boolean;
    hasWebhookSecret: boolean;
  };
  missingSecrets: string[];
  optionalMissingSecrets: string[];
  webhookUrl: string | null;
}

export interface VideoStatusSyncResult {
  id?: string;
  status?: string;
  auto_approved?: boolean;
  video_upload_id?: string | null;
  video_asset_id: string | null;
  video_playback_id?: string | null;
  hls_playback_url?: string | null;
  processing_status: ProcessingStatus;
  processing_error?: string | null;
  video_processing_progress: number;
  duration_seconds?: number;
  video_uploaded_at?: string | null;
  providerState?: string;
  ready: boolean;
  message?: string;
}

async function extractFunctionError(error: { message: string; context?: Response }): Promise<{
  message: string;
  code?: string;
  missingSecrets?: string[];
}> {
  let message = error.message;
  let code: string | undefined;
  let missingSecrets: string[] | undefined;

  const ctx = error.context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = await ctx.json();
      if (body?.error) message = String(body.error);
      if (body?.code) code = String(body.code);
      if (Array.isArray(body?.missingSecrets)) missingSecrets = body.missingSecrets.map(String);
    } catch {
      // ignore JSON parse errors
    }
  }
  return { message, code, missingSecrets };
}

export async function fetchVideoConfigStatus(): Promise<VideoConfigStatus | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.functions.invoke('video-config-status', { body: {} });
  if (error || !data) {
    return null;
  }
  return data as VideoConfigStatus;
}

export function inspectLocalVideoFile(file: File): Promise<VideoFileMetadata> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.remove();
    };

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? Math.round(video.duration) : 0;
      const width = video.videoWidth || 0;
      const height = video.videoHeight || 0;

      let resolutionLabel = 'HD';
      if (height >= 2000 || width >= 3600) resolutionLabel = '4K';
      else if (height >= 1400) resolutionLabel = '1440p';
      else if (height >= 1000) resolutionLabel = '1080p';
      else if (height >= 700) resolutionLabel = '720p';
      else if (height > 0) resolutionLabel = '480p';

      let aspectRatio = '16:9';
      if (width > 0 && height > 0) {
        const r = width / height;
        if (r >= 2.25) aspectRatio = '2.39:1';
        else if (r >= 1.95) aspectRatio = '2.00:1';
        else if (r >= 1.72) aspectRatio = '16:9';
        else if (r >= 1.45) aspectRatio = '3:2';
        else aspectRatio = '4:3';
      }

      cleanup();
      if (duration <= 0) {
        reject(new Error('Could not read video duration. Please select a valid H.264 MP4, MOV, or WebM file.'));
        return;
      }
      resolve({
        durationSeconds: duration,
        width,
        height,
        resolutionLabel,
        aspectRatio,
        fileSizeBytes: file.size,
      });
    };

    video.onerror = () => {
      cleanup();
      reject(new Error('Unable to inspect video file metadata. Please ensure the codec is supported (H.264 MP4 or WebM).'));
    };

    video.src = url;
  });
}

export interface DirectUploadInit {
  provider: VideoProvider;
  method: 'POST_MULTIPART' | 'PUT_BINARY';
  filmId: string;
  uploadUrl: string;
  uploadId?: string;
  assetId: string;
  playbackId: string | null;
  hlsPlaybackUrl: string | null;
}

export function getProviderLabel(provider?: VideoProvider | null): string {
  if (provider === 'mux') return 'Mux';
  if (provider === 'cloudflare_stream') return 'Cloudflare Stream';
  return 'Video Host';
}

export async function initializeDirectVideoUpload(params: {
  filmId: string;
  fileSizeBytes: number;
  durationSeconds: number;
  title: string;
  mimeType: string;
}): Promise<DirectUploadInit> {
  ensureSupabaseConfigured();

  const { data, error } = await supabase.functions.invoke('create-video-upload', {
    body: params,
  });

  if (error) {
    const parsed = await extractFunctionError(error as { message: string; context?: Response });
    throw new Error(parsed.message);
  }

  if (!data?.uploadUrl || !data?.assetId) {
    throw new Error(data?.error ?? 'Video provider did not return a valid direct upload URL.');
  }

  return data as DirectUploadInit;
}

export function uploadVideoBinary(
  init: DirectUploadInit,
  file: File,
  onProgress: (percent: number, loadedBytes: number) => void
): Promise<void> {
  const providerLabel = getProviderLabel(init.provider);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(init.method === 'POST_MULTIPART' ? 'POST' : 'PUT', init.uploadUrl, true);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
        onProgress(pct, evt.loaded);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100, file.size);
        resolve();
      } else {
        reject(
          new Error(
            `${providerLabel} rejected the video upload (HTTP ${xhr.status}). Check file codec, size limits, or token permissions.`
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(new Error(`Network error while uploading video directly to ${providerLabel}. Check your connection or CORS settings.`));
    };

    xhr.onabort = () => {
      reject(new Error('Video upload was cancelled.'));
    };

    if (init.method === 'POST_MULTIPART') {
      const formData = new FormData();
      formData.append('file', file);
      xhr.send(formData);
    } else {
      if (file.type) {
        xhr.setRequestHeader('Content-Type', file.type);
      }
      xhr.send(file);
    }
  });
}

export async function syncFilmVideoStatus(filmId: string): Promise<VideoStatusSyncResult> {
  ensureSupabaseConfigured();

  const { data, error } = await supabase.functions.invoke('sync-video-status', {
    body: { filmId },
  });

  if (error) {
    const parsed = await extractFunctionError(error as { message: string; context?: Response });
    throw new Error(parsed.message);
  }

  return data as VideoStatusSyncResult;
}
