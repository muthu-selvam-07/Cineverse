import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Upload,
  Video,
  Image as ImageIcon,
  Plus,
  Trash2,
  AlertCircle,
  ShieldCheck,
  Subtitles,
  RefreshCw,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { fetchFilmById, fetchReferenceTaxonomies } from '../../services/catalogService';
import {
  createFilmRecord,
  fetchCreatorQuotaSummary,
  publishCreatorFilm,
  updateFilmRecord,
} from '../../services/creatorService';
import { STORAGE_FULL_MESSAGE } from '../../config/features';
import { uploadStorageAsset } from '../../lib/supabase';
import {
  getProviderLabel,
  initializeDirectVideoUpload,
  inspectLocalVideoFile,
  syncFilmVideoStatus,
  uploadVideoBinary,
  type VideoConfigStatus,
  type VideoFileMetadata,
} from '../../lib/videoUpload';
import {
  formatBytes,
  formatDuration,
  getErrorMessage,
  slugify,
} from '../../lib/format';
import { VideoConfigBanner } from '../../components/VideoConfigBanner';
import { PageTransition } from '../../components/MotionPrimitives';
import type {
  AgeRating,
  CastCrewMember,
  Genre,
  Language,
  ProcessingStatus,
  QuotaSummary,
  SubtitleTrack,
  VideoProvider,
} from '../../types/database';

const STEPS = [
  'Video File',
  'Artwork',
  'Film Info',
  'Language & Genre',
  'Location',
  'Cast & Crew',
  'Subtitles & Rating',
  'Copyright',
  'Preview & Submit',
];

export function CreatorUploadPage() {
  const { user, creatorProfile } = useAuth();
  const { success, error: showError } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [draftFilmId, setDraftFilmId] = useState<string | null>(searchParams.get('filmId'));
  const [step, setStep] = useState(0);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [quota, setQuota] = useState<QuotaSummary | null>(null);
  const [videoConfig, setVideoConfig] = useState<VideoConfigStatus | null>(null);
  const [loadingDraft, setLoadingDraft] = useState(false);

  // Step 1: Video upload & live Mux / Cloudflare Stream state
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoMeta, setVideoMeta] = useState<VideoFileMetadata | null>(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadBytes, setUploadBytes] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [isDraggingVideo, setIsDraggingVideo] = useState(false);

  const [videoState, setVideoState] = useState<{
    provider: VideoProvider;
    uploadId: string | null;
    assetId: string | null;
    playbackId: string | null;
    hlsPlaybackUrl: string | null;
    processingStatus: ProcessingStatus;
    processingProgress: number;
    processingError: string | null;
    durationSeconds: number | null;
    fileSizeBytes: number | null;
  }>({
    provider: (import.meta.env.VITE_VIDEO_PROVIDER === 'cloudflare_stream' ? 'cloudflare_stream' : 'mux') as VideoProvider,
    uploadId: null,
    assetId: null,
    playbackId: null,
    hlsPlaybackUrl: null,
    processingStatus: 'awaiting_upload',
    processingProgress: 0,
    processingError: null,
    durationSeconds: null,
    fileSizeBytes: null,
  });

  // Step 2: Poster & Thumbnail
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [posterPreview, setPosterPreview] = useState<string | null>(null);
  const [existingPosterUrl, setExistingPosterUrl] = useState<string | null>(null);
  const [existingPosterPath, setExistingPosterPath] = useState<string | null>(null);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbPreview, setThumbPreview] = useState<string | null>(null);
  const [existingThumbUrl, setExistingThumbUrl] = useState<string | null>(null);
  const [existingThumbPath, setExistingThumbPath] = useState<string | null>(null);

  // Step 3: Film info
  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [releaseYear, setReleaseYear] = useState(new Date().getFullYear());
  const [awardsText, setAwardsText] = useState('');

  // Step 4: Language & Genre
  const [languageId, setLanguageId] = useState('');
  const [genreId, setGenreId] = useState('');
  const [secondaryGenreIds, setSecondaryGenreIds] = useState<string[]>([]);

  // Step 5: Location
  const [country, setCountry] = useState(creatorProfile?.country || 'India');
  const [stateVal, setStateVal] = useState(creatorProfile?.state || '');
  const [city, setCity] = useState(creatorProfile?.city || '');

  // Step 6: Director, Cast & Crew
  const [director, setDirector] = useState(creatorProfile?.display_name || '');
  const [writer, setWriter] = useState('');
  const [cinematographer, setCinematographer] = useState('');
  const [editor, setEditor] = useState('');
  const [musicComposer, setMusicComposer] = useState('');
  const [castCrew, setCastCrew] = useState<CastCrewMember[]>([{ name: '', role: '' }]);

  // Step 7: Subtitles & Content Rating
  const [ageRating, setAgeRating] = useState<AgeRating>('U/A 13+');
  const [existingSubtitles, setExistingSubtitles] = useState<SubtitleTrack[]>([]);
  const [subTracks, setSubTracks] = useState<Array<{ language: string; code: string; file: File }>>([]);

  // Step 8: Copyright ownership
  const [copyrightOwned, setCopyrightOwned] = useState(false);
  const [musicCleared, setMusicCleared] = useState(false);
  const [distributionGranted, setDistributionGranted] = useState(false);

  // Final submit state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchReferenceTaxonomies(), fetchCreatorQuotaSummary()])
      .then(([tax, q]) => {
        setLanguages(tax.languages);
        setGenres(tax.genres);
        setQuota(q);
      })
      .catch(() => {});
  }, []);

  // Load existing draft when resuming via ?filmId=<id>
  useEffect(() => {
    const queryFilmId = searchParams.get('filmId');
    if (!queryFilmId || !user) return;
    let active = true;
    setLoadingDraft(true);
    fetchFilmById(queryFilmId)
      .then((film) => {
        if (!active || !film) return;
        if (film.owner_user_id !== user.id) {
          showError('You do not have permission to edit this film.');
          navigate('/creator/films', { replace: true });
          return;
        }
        setDraftFilmId(film.id);
        setTitle(film.title);
        setTagline(film.tagline ?? '');
        setDescription(film.description);
        setReleaseYear(film.release_year);
        setAwardsText((film.awards ?? []).join('\n'));
        setLanguageId(film.language_id);
        setGenreId(film.genre_id);
        setSecondaryGenreIds(film.secondary_genre_ids ?? []);
        setCountry(film.country);
        setStateVal(film.state ?? '');
        setCity(film.city ?? '');
        setDirector(film.director);
        setWriter(film.writer ?? '');
        setCinematographer(film.cinematographer ?? '');
        setEditor(film.editor ?? '');
        setMusicComposer(film.music_composer ?? '');
        setCastCrew(film.cast_crew && film.cast_crew.length > 0 ? film.cast_crew : [{ name: '', role: '' }]);
        setAgeRating(film.age_rating);
        setExistingSubtitles(film.subtitles ?? []);
        setExistingPosterUrl(film.poster_url);
        setExistingPosterPath(film.poster_path);
        setPosterPreview(film.poster_url);
        setExistingThumbUrl(film.thumbnail_url);
        setExistingThumbPath(film.thumbnail_path);
        setThumbPreview(film.thumbnail_url);
        if (film.copyright_confirmed) {
          setCopyrightOwned(true);
          setMusicCleared(true);
          setDistributionGranted(true);
        }
        setVideoState({
          provider: film.video_provider,
          uploadId: film.video_upload_id,
          assetId: film.video_asset_id,
          playbackId: film.video_playback_id,
          hlsPlaybackUrl: film.hls_playback_url,
          processingStatus: film.processing_status,
          processingProgress: Number(film.video_processing_progress ?? 0),
          processingError: film.processing_error,
          durationSeconds: film.duration_seconds,
          fileSizeBytes: film.file_size_bytes,
        });
      })
      .catch((err) => showError(getErrorMessage(err)))
      .finally(() => {
        if (active) setLoadingDraft(false);
      });
    return () => {
      active = false;
    };
  }, [searchParams, user, navigate, showError]);

  const refreshVideoStatus = useCallback(
    async (filmId: string, silent = false) => {
      setCheckingStatus(true);
      try {
        const res = await syncFilmVideoStatus(filmId);
        setVideoState((prev) => ({
          ...prev,
          uploadId: res.video_upload_id ?? prev.uploadId,
          assetId: res.video_asset_id ?? prev.assetId,
          playbackId: res.video_playback_id ?? prev.playbackId,
          hlsPlaybackUrl: res.hls_playback_url ?? prev.hlsPlaybackUrl,
          processingStatus: res.processing_status,
          processingProgress: Number(res.video_processing_progress ?? prev.processingProgress),
          processingError: res.processing_error ?? null,
          durationSeconds: res.duration_seconds ?? prev.durationSeconds,
        }));
        if (res.status === 'approved') {
          success('Your film is verified and now live on Cineverse!');
          navigate('/creator/films');
          return;
        }
        if (!silent) {
          if (res.ready) {
            success(`${getProviderLabel(videoState.provider)} verified! Video is processed and ready to publish.`);
          } else if (res.processing_status === 'failed') {
            showError(res.processing_error || 'Video host reported a processing error.');
          } else {
            success(`Video status: ${res.processing_status} (${Math.round(res.video_processing_progress ?? 0)}%).`);
          }
        }
      } catch (err) {
        if (!silent) showError(getErrorMessage(err));
      } finally {
        setCheckingStatus(false);
      }
    },
    [success, showError, navigate, videoState.provider]
  );

  // Poll provider status automatically while uploading / processing (Mux uploadId OR Cloudflare assetId)
  useEffect(() => {
    if (!draftFilmId || (!videoState.assetId && !videoState.uploadId)) return;
    if (videoState.processingStatus !== 'processing' && videoState.processingStatus !== 'uploading') return;
    if (videoUploading) return;

    const timer = window.setInterval(() => {
      refreshVideoStatus(draftFilmId, true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [draftFilmId, videoState.assetId, videoState.uploadId, videoState.processingStatus, videoUploading, refreshVideoStatus]);

  const limitBytes = quota?.storage?.limit_bytes ?? 209715200; // 200 MB
  const usedBytes = quota?.storage?.total_bytes ?? 0;
  const remainingBytes = quota?.storage?.remaining_bytes ?? Math.max(0, limitBytes - usedBytes);
  const maxDuration = quota?.storage?.max_duration_seconds ?? 1200; // 20 min
  const storageFull = remainingBytes <= 0;
  const usedMb = Math.round((usedBytes / (1024 * 1024)) * 10) / 10;
  const limitMb = Math.round(limitBytes / (1024 * 1024));
  const remainingMb = Math.max(0, Math.round((remainingBytes / (1024 * 1024)) * 10) / 10);
  const storagePct = Math.min(100, (usedBytes / Math.max(1, limitBytes)) * 100);

  const refreshQuota = useCallback(() => {
    fetchCreatorQuotaSummary()
      .then((q) => setQuota(q))
      .catch(() => {});
  }, []);

  const ensureDraftRowExists = async (): Promise<string> => {
    if (draftFilmId) return draftFilmId;
    if (!user || !creatorProfile) {
      throw new Error('Sign in as a creator to save your film draft.');
    }

    const fallbackLanguageId = languageId || languages[0]?.id;
    const fallbackGenreId = genreId || genres[0]?.id;
    if (!fallbackLanguageId || !fallbackGenreId) {
      throw new Error('Languages and genres are still loading from Supabase. Please wait a second and retry.');
    }

    const draftTitle = title.trim() || videoFile?.name.replace(/\.[^.]+$/, '') || 'Untitled Draft';
    const created = await createFilmRecord({
      creator_id: creatorProfile.id,
      owner_user_id: user.id,
      title: draftTitle,
      slug: `${slugify(draftTitle)}-${Math.random().toString(36).slice(2, 7)}`,
      description: description.trim() || 'Draft submission pending final description.',
      director: director.trim() || creatorProfile.display_name,
      language_id: fallbackLanguageId,
      genre_id: fallbackGenreId,
      country: country.trim() || creatorProfile.country || 'India',
      release_year: Number(releaseYear) || new Date().getFullYear(),
      duration_seconds: videoMeta?.durationSeconds ?? 60,
      age_rating: ageRating,
      status: 'draft',
      copyright_confirmed: false,
    });

    setDraftFilmId(created.id);
    if (!title.trim()) setTitle(draftTitle);
    if (!languageId) setLanguageId(fallbackLanguageId);
    if (!genreId) setGenreId(fallbackGenreId);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('filmId', created.id);
    setSearchParams(nextParams, { replace: true });
    return created.id;
  };

  const processSelectedVideo = async (file: File) => {
    setUploadError(null);
    setUploadProgress(0);
    setVideoFile(file);

    try {
      const meta = await inspectLocalVideoFile(file);
      setVideoMeta(meta);
      if (storageFull) {
        setUploadError(STORAGE_FULL_MESSAGE);
      } else if (meta.fileSizeBytes > remainingBytes) {
        setUploadError(
          `This video (${formatBytes(meta.fileSizeBytes)}) exceeds your remaining storage (${formatBytes(remainingBytes)} free out of ${limitMb} MB). Delete an existing video to free space.`
        );
      } else if (meta.durationSeconds > maxDuration) {
        setUploadError(
          `Duration (${formatDuration(meta.durationSeconds)}) exceeds the maximum limit of ${Math.round(maxDuration / 60)} minutes per video.`
        );
      }
    } catch (err) {
      setVideoMeta(null);
      setUploadError(getErrorMessage(err));
    }
  };

  const handleVideoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processSelectedVideo(file);
  };

  const handleVideoDrop = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDraggingVideo(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processSelectedVideo(file);
  };

  const handleStartDirectUpload = async () => {
    if (!videoFile || !videoMeta) return;
    if (storageFull) {
      setUploadError(STORAGE_FULL_MESSAGE);
      showError(STORAGE_FULL_MESSAGE);
      return;
    }
    if (videoMeta.fileSizeBytes > remainingBytes) {
      const msg = `This video (${formatBytes(videoMeta.fileSizeBytes)}) exceeds your remaining storage (${formatBytes(remainingBytes)} free). Delete an existing video to upload a new one.`;
      setUploadError(msg);
      showError(msg);
      return;
    }
    if (videoMeta.durationSeconds > maxDuration) {
      const msg = `Video duration (${formatDuration(videoMeta.durationSeconds)}) exceeds the ${Math.round(maxDuration / 60)}-minute limit per video.`;
      setUploadError(msg);
      showError(msg);
      return;
    }

    setVideoUploading(true);
    setUploadError(null);
    setUploadProgress(0);
    try {
      // 1. Guarantee a real Supabase draft row exists so the backend saves the Cloudflare UID immediately
      const ensuredFilmId = await ensureDraftRowExists();

      // 2. Request authenticated Cloudflare Stream direct upload URL (backend persists UID in films table!)
      const init = await initializeDirectVideoUpload({
        filmId: ensuredFilmId,
        fileSizeBytes: videoMeta.fileSizeBytes,
        durationSeconds: videoMeta.durationSeconds,
        title: title.trim() || videoFile.name,
        mimeType: videoFile.type || 'video/mp4',
      });

      setVideoState({
        provider: init.provider,
        uploadId: init.uploadId ?? init.assetId,
        assetId: init.provider === 'mux' ? null : init.assetId,
        playbackId: init.playbackId,
        hlsPlaybackUrl: init.hlsPlaybackUrl,
        processingStatus: 'uploading',
        processingProgress: 0,
        processingError: null,
        durationSeconds: videoMeta.durationSeconds,
        fileSizeBytes: videoMeta.fileSizeBytes,
      });

      // 3. Upload video binary directly from browser to Mux / Cloudflare Stream with live progress
      await uploadVideoBinary(init, videoFile, (pct, loaded) => {
        setUploadProgress(pct);
        setUploadBytes(loaded);
      });

      setVideoUploading(false);
      setVideoState((prev) => ({ ...prev, processingStatus: 'processing' }));
      success(`Uploaded directly to ${getProviderLabel(init.provider)}. Tracking saved & transcoding started.`);

      // 4. Immediately verify upload & processing state against provider API
      await refreshVideoStatus(ensuredFilmId, true);
      refreshQuota();
    } catch (err) {
      const msg = getErrorMessage(err);
      setUploadError(msg);
      showError(msg);
      refreshQuota();
    } finally {
      setVideoUploading(false);
    }
  };

  const handlePosterPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showError('Poster must be under 5 MB.');
      return;
    }
    setPosterFile(file);
    setPosterPreview(URL.createObjectURL(file));
  };

  const handleThumbPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      showError('Thumbnail must be under 8 MB.');
      return;
    }
    setThumbFile(file);
    setThumbPreview(URL.createObjectURL(file));
  };

  const handleAddSubtitle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubTracks((prev) => [...prev, { language: 'English', code: 'en', file }]);
    e.target.value = '';
  };

  const metadataValid =
    title.trim().length > 0 &&
    description.trim().length >= 20 &&
    Boolean(languageId) &&
    Boolean(genreId) &&
    country.trim().length > 0 &&
    director.trim().length > 0;

  const copyrightValid = copyrightOwned && musicCleared && distributionGranted;
  const videoUidSaved = Boolean(videoState.assetId && draftFilmId);
  const videoReady = videoUidSaved && videoState.processingStatus === 'ready' && Boolean(videoState.hlsPlaybackUrl);
  const canSubmitForApproval = videoReady && metadataValid && copyrightValid;

  const validateStep = (s: number): string | null => {
    if (s === 2) {
      if (!title.trim()) return 'Film title is required.';
      if (description.trim().length < 20) return 'Please provide a synopsis of at least 20 characters.';
    }
    if (s === 3) {
      if (!languageId) return 'Select the primary language.';
      if (!genreId) return 'Select the primary genre.';
    }
    if (s === 4) {
      if (!country.trim()) return 'Country is required.';
    }
    if (s === 5) {
      if (!director.trim()) return 'Director name is required.';
    }
    if (s === 7) {
      if (!copyrightValid) {
        return 'All three copyright & ownership declarations must be confirmed before submitting.';
      }
    }
    return null;
  };

  const goNext = () => {
    if (step === 0 && videoFile && !videoState.uploadId && !videoState.assetId && videoConfig?.configured) {
      showError('Click "Upload to Mux" to upload your selected video first, or continue to save as a draft later.');
    }
    const err = validateStep(step);
    if (err) {
      showError(err);
      return;
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleSubmit = async (submitAs: 'pending' | 'draft') => {
    if (!user || !creatorProfile) return;
    setSubmitError(null);

    if (submitAs === 'pending') {
      if (!videoUidSaved) {
        setSubmitError(
          `No verified ${getProviderLabel(videoState.provider)} video asset ID is attached yet. Upload your video in Step 1 and wait for processing, or save as a draft.`
        );
        return;
      }
      if (!videoReady) {
        setSubmitError(
          `Video processing status is "${videoState.processingStatus}". Wait until ${getProviderLabel(videoState.provider)} verifies "ready" before submitting for approval.`
        );
        return;
      }
      if (!metadataValid) {
        setSubmitError('Complete required film info, language, genre, country, and director before submitting.');
        return;
      }
      if (!copyrightValid) {
        setSubmitError('Confirm all three copyright ownership declarations in Step 8.');
        setStep(7);
        return;
      }
    } else {
      if (!title.trim() || !languageId || !genreId || !director.trim() || !country.trim()) {
        setSubmitError('Please fill title, language, genre, country, and director to save a draft.');
        return;
      }
    }

    setSubmitting(true);
    try {
      let posterUrl = existingPosterUrl;
      let posterPath = existingPosterPath;
      let thumbnailUrl = existingThumbUrl;
      let thumbnailPath = existingThumbPath;

      if (posterFile) {
        const p = await uploadStorageAsset('posters', user.id, posterFile, 'poster');
        posterUrl = p.publicUrl;
        posterPath = p.path;
      }
      if (thumbFile) {
        const t = await uploadStorageAsset('thumbnails', user.id, thumbFile, 'thumbnail');
        thumbnailUrl = t.publicUrl;
        thumbnailPath = t.path;
      }

      const uploadedSubtitles: SubtitleTrack[] = [...existingSubtitles];
      for (const tr of subTracks) {
        const subUp = await uploadStorageAsset('subtitles', user.id, tr.file, `sub-${tr.code}`);
        uploadedSubtitles.push({
          language: tr.language,
          code: tr.code,
          url: subUp.publicUrl,
          path: subUp.path,
        });
      }

      const awards = awardsText
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean);

      // Save metadata as draft first; publishing runs strictly through the publish-film Edge Function
      const payload: Record<string, unknown> = {
        title: title.trim(),
        tagline: tagline.trim() || null,
        description: description.trim() || 'Draft submission pending final description.',
        director: director.trim(),
        writer: writer.trim() || null,
        cinematographer: cinematographer.trim() || null,
        editor: editor.trim() || null,
        music_composer: musicComposer.trim() || null,
        cast_crew: castCrew.filter((m) => m.name.trim() && m.role.trim()),
        language_id: languageId,
        genre_id: genreId,
        secondary_genre_ids: secondaryGenreIds,
        country: country.trim(),
        state: stateVal.trim() || null,
        city: city.trim() || null,
        release_year: Number(releaseYear) || new Date().getFullYear(),
        duration_seconds: videoState.durationSeconds ?? videoMeta?.durationSeconds ?? 60,
        age_rating: ageRating,
        poster_url: posterUrl,
        poster_path: posterPath,
        thumbnail_url: thumbnailUrl,
        thumbnail_path: thumbnailPath,
        file_size_bytes: videoState.fileSizeBytes ?? videoMeta?.fileSizeBytes ?? null,
        resolution_label: videoMeta?.resolutionLabel ?? '1080p',
        aspect_ratio: videoMeta?.aspectRatio ?? '16:9',
        subtitles: uploadedSubtitles,
        has_subtitles: uploadedSubtitles.length > 0,
        awards,
        status: 'draft',
        copyright_confirmed: copyrightValid,
      };

      let savedFilmId = draftFilmId;
      if (savedFilmId) {
        await updateFilmRecord(savedFilmId, payload);
      } else {
        const created = await createFilmRecord({
          ...payload,
          creator_id: creatorProfile.id,
          owner_user_id: user.id,
          slug: `${slugify(title)}-${Math.random().toString(36).slice(2, 7)}`,
        });
        savedFilmId = created.id;
        setDraftFilmId(created.id);
      }

      if (submitAs === 'pending') {
        const pubResult = await publishCreatorFilm(savedFilmId);
        if (pubResult.published) {
          success('Your film is published and now live on Cineverse!');
        } else {
          success('Your film has been submitted for review and will go live once approved.');
        }
      } else {
        success('Draft saved in My Films.');
      }
      navigate('/creator/films');
    } catch (err) {
      const msg = getErrorMessage(err);
      setSubmitError(msg);
      showError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const selectedLanguage = languages.find((l) => l.id === languageId)?.name;
  const selectedGenre = genres.find((g) => g.id === genreId)?.name;

  if (loadingDraft) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-10 w-64" />
        <div className="skeleton h-80 w-full" />
      </div>
    );
  }

  return (
    <PageTransition className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DED3C6] pb-6">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#873B45]">
            {draftFilmId ? 'Resuming Saved Draft' : '9-Step Submission Studio'}
          </p>
          <h1 className="mt-1.5 font-serif text-[38px] font-medium leading-tight text-[#25211E] sm:text-[48px]">
            {draftFilmId && title ? title : 'Upload Short Film'}
          </h1>
        </div>
        {quota && (
          <div className="w-full rounded-md border border-[#DED3C6] bg-[#FFFCF7] px-4 py-3 text-right sm:w-auto sm:min-w-[260px]">
            <div className="flex items-center justify-between gap-4 font-mono text-[10px] uppercase tracking-[0.12em]">
              <span className="text-[#766D65]">Storage Used</span>
              <span className={storageFull ? 'font-semibold text-[#8C2F39]' : 'font-semibold text-[#873B45]'}>
                {usedMb} MB / {limitMb} MB
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EDE4D8]">
              <div
                className={`h-full rounded-full transition-all ${storageFull ? 'bg-[#8C2F39]' : 'bg-[#873B45]'}`}
                style={{ width: `${storagePct}%` }}
              />
            </div>
            <p className="mt-1.5 font-mono text-[10px] text-[#766D65]">
              {remainingMb} MB remaining · Max {Math.round(maxDuration / 60)} min / video · Unlimited videos
            </p>
          </div>
        )}
      </div>

      {/* Live Video Host Configuration Status */}
      <VideoConfigBanner onStatusLoaded={setVideoConfig} />

      {storageFull && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-[#DFBDC2] bg-[#F2E4E6] px-5 py-4 text-sm text-[#8C2F39]">
          <span>{STORAGE_FULL_MESSAGE}</span>
          <Link to="/creator/films" className="rounded-sm bg-[#873B45] px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#FFFCF7]">
            Manage My Films
          </Link>
        </div>
      )}

      {/* 9-Step Progress Rail */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-2">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx)}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.1em] transition-colors ${
              idx === step
                ? 'border-[#873B45] bg-[#873B45] text-[#FFFCF7]'
                : idx < step
                ? 'border-[#C3D6CA] bg-[#E8F0EB] text-[#2F5D46]'
                : 'border-[#DED3C6] bg-[#FFFCF7] text-[#5C534B] hover:border-[#873B45] hover:text-[#873B45]'
            }`}
          >
            <span>{idx < step ? <Check className="h-3 w-3" /> : `${idx + 1}.`}</span>
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Step Body */}
      <div className="cv-card p-6 sm:p-8">
        {/* STEP 1: VIDEO */}
        {step === 0 && (
          <div className="space-y-6">
            <div>
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">
                Step 1 of 9 · {getProviderLabel(videoConfig?.activeProvider ?? videoConfig?.primaryProvider ?? videoState.provider)} Direct Upload
              </p>
              <h2 className="mt-1 font-serif text-3xl font-medium text-[#25211E]">Upload Film Video</h2>
              <p className="mt-1.5 text-sm text-[#5C534B]">
                The backend generates an authenticated one-time direct upload URL, persists the real upload/asset ID in Supabase immediately, and verifies transcoding via webhook &amp; live status sync.
              </p>
            </div>

            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingVideo(true);
              }}
              onDragLeave={() => setIsDraggingVideo(false)}
              onDrop={handleVideoDrop}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed px-6 py-14 text-center transition-colors ${
                isDraggingVideo
                  ? 'border-[#873B45] bg-[#F2E4E6]/60'
                  : 'border-[#CBBCAE] bg-[#F5F0E8] hover:border-[#873B45]'
              }`}
            >
              <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#DED3C6] bg-[#FFFCF7] text-[#873B45] shadow-xs">
                <Video className="h-6 w-6" strokeWidth={1.6} />
              </span>
              <span className="font-serif text-2xl font-medium text-[#25211E]">
                {videoFile
                  ? videoFile.name
                  : videoState.assetId
                  ? 'Drop or select new video to replace current upload'
                  : 'Drag & drop master video file, or click to browse'}
              </span>
              <span className="mt-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[#766D65]">
                MP4 / MOV / WebM · {remainingMb} MB free of {limitMb} MB total · Max {Math.round(maxDuration / 60)} min / video
              </span>
              <input type="file" accept="video/mp4,video/quicktime,video/webm" className="hidden" onChange={handleVideoSelect} />
            </label>

            {videoMeta && (
              <div className="grid grid-cols-2 gap-4 rounded-md border border-[#DED3C6] bg-[#F5F0E8] p-4 sm:grid-cols-4">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#766D65]">Duration</p>
                  <p className="mt-1 font-mono text-sm font-medium text-[#25211E]">{formatDuration(videoMeta.durationSeconds)}</p>
                </div>
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#766D65]">File Size</p>
                  <p className="mt-1 font-mono text-sm font-medium text-[#25211E]">{formatBytes(videoMeta.fileSizeBytes)}</p>
                </div>
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#766D65]">Resolution</p>
                  <p className="mt-1 font-mono text-sm font-medium text-[#25211E]">{videoMeta.resolutionLabel}</p>
                </div>
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#766D65]">Aspect Ratio</p>
                  <p className="mt-1 font-mono text-sm font-medium text-[#25211E]">{videoMeta.aspectRatio}</p>
                </div>
              </div>
            )}

            {uploadError && (
              <div className="flex items-start gap-2.5 rounded-md border border-[#DFBDC2] bg-[#F2E4E6] px-4 py-3 text-xs text-[#8C2F39]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            {videoUploading && (
              <div className="space-y-2 rounded-md border border-[#DED3C6] bg-[#F5F0E8] p-4">
                <div className="flex justify-between font-mono text-xs">
                  <span className="font-medium text-[#873B45]">Uploading directly to {getProviderLabel(videoState.provider)}...</span>
                  <span className="font-medium text-[#25211E]">
                    {uploadProgress}% ({formatBytes(uploadBytes)})
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#DED3C6]">
                  <div className="h-full rounded-full bg-[#873B45] transition-all" style={{ width: `${uploadProgress}%` }} />
                </div>
              </div>
            )}

            {/* Persisted Video Host Asset / Upload Status Card */}
            {(videoState.assetId || videoState.uploadId) && (
              <div
                className={`space-y-3 rounded-md border p-4 text-xs ${
                  videoState.processingStatus === 'ready'
                    ? 'border-[#C3D6CA] bg-[#E8F0EB] text-[#244B37]'
                    : videoState.processingStatus === 'failed'
                    ? 'border-[#DFBDC2] bg-[#F2E4E6] text-[#8C2F39]'
                    : 'border-[#E3CFAF] bg-[#F6ECDC] text-[#6D4612]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {videoState.processingStatus === 'ready' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5D46]" />
                    ) : videoState.processingStatus === 'failed' ? (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#8C2F39]" />
                    ) : (
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#8A5A19]" />
                    )}
                    <div>
                      <p className="font-semibold text-[#25211E]">
                        {videoState.processingStatus === 'ready'
                          ? `Verified Ready on ${getProviderLabel(videoState.provider)}`
                          : videoState.processingStatus === 'failed'
                          ? 'Video Processing Failed'
                          : videoState.processingStatus === 'uploading'
                          ? 'Waiting for Direct Upload Completion'
                          : `${getProviderLabel(videoState.provider)} Processing (${Math.round(videoState.processingProgress)}%)`}
                      </p>
                      <p className="mt-1 font-mono text-[10px] opacity-90">
                        Provider: {videoState.provider}
                        {videoState.assetId ? ` · Asset ID: ${videoState.assetId}` : ''}
                        {!videoState.assetId && videoState.uploadId ? ` · Upload ID: ${videoState.uploadId}` : ''}
                        {videoState.playbackId ? ` · Playback ID: ${videoState.playbackId}` : ''}
                      </p>
                      {videoState.processingError && (
                        <p className="mt-1.5 text-[#8C2F39]">{videoState.processingError}</p>
                      )}
                    </div>
                  </div>
                  {draftFilmId && (
                    <button
                      type="button"
                      disabled={checkingStatus}
                      onClick={() => refreshVideoStatus(draftFilmId, false)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-[#CBBCAE] bg-[#FFFCF7] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#25211E] hover:border-[#873B45] hover:text-[#873B45] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${checkingStatus ? 'animate-spin' : ''}`} />
                      Check Status
                    </button>
                  )}
                </div>
                {videoState.processingStatus === 'processing' && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#FFFCF7]/80">
                    <div
                      className="h-full rounded-full bg-[#8A5A19] transition-all"
                      style={{ width: `${Math.max(8, videoState.processingProgress)}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            {videoFile && !videoState.uploadId && !videoState.assetId && !videoUploading && videoConfig?.configured && (
              <div className="flex items-center gap-2 rounded-md border border-[#E3CFAF] bg-[#F6ECDC] px-4 py-2.5 text-xs text-[#6D4612]">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#8A5A19]" />
                <span>
                  File selected — click <strong className="text-[#25211E]">Upload to {getProviderLabel(videoConfig.activeProvider)}</strong> below to create the real upload URL &amp; start uploading.
                </span>
              </div>
            )}

            {videoFile && videoMeta && (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleStartDirectUpload}
                  disabled={videoUploading || storageFull || Boolean(videoConfig && !videoConfig.configured)}
                  className="inline-flex items-center gap-2 rounded-sm bg-[#873B45] px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7] hover:bg-[#6E2E37] disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" />
                  <span>
                    {videoUploading
                      ? 'Uploading...'
                      : videoState.assetId || videoState.uploadId
                      ? `Re-upload Video to ${getProviderLabel(videoConfig?.activeProvider ?? videoState.provider)}`
                      : `Upload to ${getProviderLabel(videoConfig?.activeProvider ?? videoConfig?.primaryProvider ?? videoState.provider)}`}
                  </span>
                </button>
                {videoConfig && !videoConfig.configured && (
                  <span className="text-xs text-[#8A5A19]">
                    Add {videoConfig.missingSecrets.join(' & ')} in Supabase Secrets to enable this button.
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 2: POSTER & THUMBNAIL */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">Step 2 of 9</p>
              <h2 className="mt-1 font-serif text-3xl font-medium text-[#25211E]">Poster &amp; Thumbnail</h2>
              <p className="mt-1.5 text-sm text-[#5C534B]">
                Uploaded securely to Supabase Storage (<code className="font-mono text-[#25211E]">posters</code> &amp; <code className="font-mono text-[#25211E]">thumbnails</code> buckets).
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-12">
              <div className="md:col-span-4">
                <label className="cine-label">Vertical Poster (2:3 Ratio)</label>
                <label className="flex aspect-[2/3] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-md border-2 border-dashed border-[#CBBCAE] bg-[#F5F0E8] hover:border-[#873B45]">
                  {posterPreview ? (
                    <img src={posterPreview} alt="Poster preview" className="h-full w-full object-cover" />
                  ) : (
                    <div className="p-4 text-center">
                      <ImageIcon className="mx-auto mb-2 h-7 w-7 text-[#873B45]" />
                      <p className="text-xs font-medium text-[#25211E]">Select Poster</p>
                      <p className="mt-1 text-[10px] text-[#766D65]">JPG/PNG/WebP · Max 5 MB</p>
                    </div>
                  )}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handlePosterPick} />
                </label>
              </div>

              <div className="md:col-span-8">
                <label className="cine-label">Widescreen Still / Thumbnail (16:9 Ratio)</label>
                <label className="flex aspect-video cursor-pointer flex-col items-center justify-center overflow-hidden rounded-md border-2 border-dashed border-[#CBBCAE] bg-[#F5F0E8] hover:border-[#873B45]">
                  {thumbPreview ? (
                    <img src={thumbPreview} alt="Thumbnail preview" className="h-full w-full object-cover" />
                  ) : (
                    <div className="p-4 text-center">
                      <ImageIcon className="mx-auto mb-2 h-7 w-7 text-[#873B45]" />
                      <p className="text-xs font-medium text-[#25211E]">Select Widescreen Still</p>
                      <p className="mt-1 text-[10px] text-[#766D65]">1920×1080 recommended · Max 8 MB</p>
                    </div>
                  )}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleThumbPick} />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: FILM INFO */}
        {step === 2 && (
          <div className="max-w-2xl space-y-5">
            <div>
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">Step 3 of 9</p>
              <h2 className="mt-1 font-serif text-3xl font-medium text-[#25211E]">Film Information</h2>
            </div>
            <div>
              <label className="cine-label">Film Title *</label>
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Monsoon Lanterns" className="cine-input" />
            </div>
            <div>
              <label className="cine-label">Logline / Tagline</label>
              <input type="text" value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="One quiet night before the harbor closes forever." className="cine-input" />
            </div>
            <div>
              <label className="cine-label">Synopsis / Description *</label>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={5} placeholder="Describe the story, mood, and themes without major spoilers..." className="cine-input resize-none" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="cine-label">Release Year *</label>
                <input type="number" min={1950} max={2030} value={releaseYear} onChange={(e) => setReleaseYear(Number(e.target.value))} className="cine-input" />
              </div>
            </div>
            <div>
              <label className="cine-label">Festival Laurels / Awards (one per line, optional)</label>
              <textarea value={awardsText} onChange={(e) => setAwardsText(e.target.value)} rows={3} placeholder="MAMI Mumbai Official Selection 2026&#10;Busan Short Film Finalist" className="cine-input resize-none" />
            </div>
          </div>
        )}

        {/* STEP 4: LANGUAGE & GENRE */}
        {step === 3 && (
          <div className="max-w-2xl space-y-6">
            <div>
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">Step 4 of 9</p>
              <h2 className="mt-1 font-serif text-3xl font-medium text-[#25211E]">Language &amp; Genre</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="cine-label">Primary Language *</label>
                <select value={languageId} onChange={(e) => setLanguageId(e.target.value)} className="cine-input">
                  <option value="">Select language</option>
                  {languages.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} {l.native_name ? `(${l.native_name})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="cine-label">Primary Genre *</label>
                <select value={genreId} onChange={(e) => setGenreId(e.target.value)} className="cine-input">
                  <option value="">Select genre</option>
                  {genres.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="cine-label">Secondary Genres (optional)</label>
              <div className="flex flex-wrap gap-2">
                {genres
                  .filter((g) => g.id !== genreId)
                  .map((g) => {
                    const selected = secondaryGenreIds.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          setSecondaryGenreIds((prev) =>
                            selected ? prev.filter((x) => x !== g.id) : [...prev, g.id]
                          )
                        }
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                          selected
                            ? 'border-[#873B45] bg-[#873B45] text-[#FFFCF7]'
                            : 'border-[#DED3C6] bg-[#FFFCF7] text-[#5C534B] hover:border-[#873B45] hover:text-[#873B45]'
                        }`}
                      >
                        {g.name}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: LOCATION */}
        {step === 4 && (
          <div className="max-w-2xl space-y-5">
            <div>
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">Step 5 of 9</p>
              <h2 className="mt-1 font-serif text-3xl font-medium text-[#25211E]">Country, State &amp; City</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="cine-label">Country *</label>
                <input type="text" value={country} onChange={(e) => setCountry(e.target.value)} placeholder="India" className="cine-input" />
              </div>
              <div>
                <label className="cine-label">State / Province</label>
                <input type="text" value={stateVal} onChange={(e) => setStateVal(e.target.value)} placeholder="Tamil Nadu" className="cine-input" />
              </div>
              <div>
                <label className="cine-label">City</label>
                <input type="text" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Chennai" className="cine-input" />
              </div>
            </div>
          </div>
        )}

        {/* STEP 6: DIRECTOR, CAST & CREW */}
        {step === 5 && (
          <div className="max-w-3xl space-y-6">
            <div>
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">Step 6 of 9</p>
              <h2 className="mt-1 font-serif text-3xl font-medium text-[#25211E]">Director, Cast &amp; Crew</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="cine-label">Director *</label>
                <input type="text" value={director} onChange={(e) => setDirector(e.target.value)} className="cine-input" />
              </div>
              <div>
                <label className="cine-label">Writer</label>
                <input type="text" value={writer} onChange={(e) => setWriter(e.target.value)} className="cine-input" />
              </div>
              <div>
                <label className="cine-label">Cinematographer</label>
                <input type="text" value={cinematographer} onChange={(e) => setCinematographer(e.target.value)} className="cine-input" />
              </div>
              <div>
                <label className="cine-label">Editor</label>
                <input type="text" value={editor} onChange={(e) => setEditor(e.target.value)} className="cine-input" />
              </div>
              <div>
                <label className="cine-label">Music Composer</label>
                <input type="text" value={musicComposer} onChange={(e) => setMusicComposer(e.target.value)} className="cine-input" />
              </div>
            </div>
            <div className="border-t border-[#DED3C6] pt-5">
              <div className="mb-3 flex items-center justify-between">
                <label className="cine-label mb-0">Additional Cast &amp; Crew</label>
                <button
                  type="button"
                  onClick={() => setCastCrew((prev) => [...prev, { name: '', role: '' }])}
                  className="inline-flex items-center gap-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#873B45]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Credit
                </button>
              </div>
              <div className="space-y-2.5">
                {castCrew.map((row, idx) => (
                  <div key={idx} className="flex gap-2.5">
                    <input
                      type="text"
                      placeholder="Name"
                      value={row.name}
                      onChange={(e) =>
                        setCastCrew((prev) => prev.map((m, i) => (i === idx ? { ...m, name: e.target.value } : m)))
                      }
                      className="cine-input flex-1"
                    />
                    <input
                      type="text"
                      placeholder="Role (e.g. Lead Actor)"
                      value={row.role}
                      onChange={(e) =>
                        setCastCrew((prev) => prev.map((m, i) => (i === idx ? { ...m, role: e.target.value } : m)))
                      }
                      className="cine-input flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => setCastCrew((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-sm border border-[#DED3C6] bg-[#FFFCF7] px-3 text-[#766D65] hover:border-[#8C2F39] hover:text-[#8C2F39]"
                      aria-label="Remove credit"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* STEP 7: SUBTITLES & RATING */}
        {step === 6 && (
          <div className="max-w-2xl space-y-6">
            <div>
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">Step 7 of 9</p>
              <h2 className="mt-1 font-serif text-3xl font-medium text-[#25211E]">Subtitles &amp; Content Rating</h2>
            </div>
            <div>
              <label className="cine-label">Age / Content Rating</label>
              <div className="flex flex-wrap gap-2">
                {(['U', 'U/A 7+', 'U/A 13+', 'U/A 16+', 'A'] as AgeRating[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAgeRating(r)}
                    className={`rounded-sm border px-4 py-2 font-mono text-xs font-medium ${
                      ageRating === r
                        ? 'border-[#873B45] bg-[#873B45] text-[#FFFCF7]'
                        : 'border-[#CBBCAE] bg-[#FFFCF7] text-[#5C534B] hover:border-[#25211E]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div className="border-t border-[#DED3C6] pt-5">
              <div className="mb-3 flex items-center justify-between">
                <label className="cine-label mb-0">Subtitle Tracks (.vtt)</label>
                <label className="cursor-pointer rounded-sm border border-[#CBBCAE] bg-[#FFFCF7] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#873B45] hover:border-[#873B45]">
                  <span className="inline-flex items-center gap-1.5">
                    <Subtitles className="h-3.5 w-3.5" /> Add .VTT File
                  </span>
                  <input type="file" accept=".vtt,text/vtt" className="hidden" onChange={handleAddSubtitle} />
                </label>
              </div>
              {existingSubtitles.map((tr) => (
                <div key={tr.url} className="mb-2 flex items-center justify-between rounded-sm border border-[#DED3C6] bg-[#F5F0E8] px-3 py-2 text-xs text-[#5C534B]">
                  <span>{tr.language} ({tr.code}) — saved</span>
                  <button
                    type="button"
                    onClick={() => setExistingSubtitles((prev) => prev.filter((x) => x.url !== tr.url))}
                    className="text-[#766D65] hover:text-[#8C2F39]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {subTracks.map((tr, idx) => (
                <div key={idx} className="mb-2 flex flex-wrap items-center gap-2 rounded-sm border border-[#DED3C6] bg-[#F5F0E8] p-3">
                  <input
                    type="text"
                    value={tr.language}
                    onChange={(e) =>
                      setSubTracks((prev) => prev.map((x, i) => (i === idx ? { ...x, language: e.target.value } : x)))
                    }
                    className="cine-input w-36"
                  />
                  <input
                    type="text"
                    value={tr.code}
                    onChange={(e) =>
                      setSubTracks((prev) => prev.map((x, i) => (i === idx ? { ...x, code: e.target.value } : x)))
                    }
                    className="cine-input w-20 font-mono"
                  />
                  <span className="flex-1 truncate font-mono text-[11px] text-[#5C534B]">{tr.file.name}</span>
                  <button
                    type="button"
                    onClick={() => setSubTracks((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[#766D65] hover:text-[#8C2F39]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 8: COPYRIGHT */}
        {step === 7 && (
          <div className="max-w-2xl space-y-5">
            <div>
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">Step 8 of 9</p>
              <h2 className="mt-1 flex items-center gap-2.5 font-serif text-3xl font-medium text-[#25211E]">
                <ShieldCheck className="h-6 w-6 text-[#873B45]" />
                Copyright Ownership Confirmation
              </h2>
            </div>
            <div className="space-y-3 rounded-md border border-[#DED3C6] bg-[#F5F0E8] p-5 text-sm text-[#5C534B]">
              <label className="flex items-start gap-3">
                <input type="checkbox" checked={copyrightOwned} onChange={(e) => setCopyrightOwned(e.target.checked)} className="mt-1 accent-[#873B45]" />
                <span>I confirm that I am the rightful owner or authorized distributor of this short film and all visual footage contained within it.</span>
              </label>
              <label className="flex items-start gap-3">
                <input type="checkbox" checked={musicCleared} onChange={(e) => setMusicCleared(e.target.checked)} className="mt-1 accent-[#873B45]" />
                <span>All music scores, archival footage, sound effects, and talent releases have been properly cleared for online streaming.</span>
              </label>
              <label className="flex items-start gap-3">
                <input type="checkbox" checked={distributionGranted} onChange={(e) => setDistributionGranted(e.target.checked)} className="mt-1 accent-[#873B45]" />
                <span>I grant Cineverse a non-exclusive license to host and stream this film publicly once approved, while I retain 100% copyright ownership.</span>
              </label>
            </div>
          </div>
        )}

        {/* STEP 9: PREVIEW & SUBMIT */}
        {step === 8 && (
          <div className="space-y-6">
            <div>
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">Step 9 of 9</p>
              <h2 className="mt-1 font-serif text-3xl font-medium text-[#25211E]">Preview &amp; Submit</h2>
            </div>

            <div className="grid gap-8 rounded-md border border-[#DED3C6] bg-[#F5F0E8] p-6 md:grid-cols-12">
              <div className="md:col-span-3">
                <div className="aspect-[2/3] overflow-hidden rounded-sm border border-[#DED3C6] bg-[#FFFCF7]">
                  {posterPreview ? (
                    <img src={posterPreview} alt="Preview poster" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center p-4 text-center text-xs text-[#766D65]">No poster selected</div>
                  )}
                </div>
              </div>
              <div className="space-y-3 md:col-span-9">
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#873B45]">
                  {selectedLanguage || 'Language missing'} · {selectedGenre || 'Genre missing'} · {ageRating} · {releaseYear}
                </p>
                <h3 className="font-serif text-4xl font-medium text-[#25211E]">{title || 'Untitled Short Film'}</h3>
                {tagline && <p className="font-serif text-xl italic text-[#5C534B]">{tagline}</p>}
                <p className="text-sm text-[#5C534B]">{description || 'No description provided.'}</p>

                {/* Publishing Readiness Checklist */}
                <div className="mt-4 space-y-2 border-t border-[#DED3C6] pt-4 text-xs">
                  <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#5C534B]">
                    Publishing Gate (enforced server-side)
                  </p>
                  {[
                    {
                      ok: videoUidSaved,
                      label: videoUidSaved
                        ? `${getProviderLabel(videoState.provider)} asset ID saved (${videoState.assetId})`
                        : 'Upload video in Step 1 to generate & persist a real video asset ID',
                    },
                    {
                      ok: videoReady,
                      label: videoReady
                        ? `${getProviderLabel(videoState.provider)} processing verified: READY`
                        : `Video processing status must be "ready" (current: ${videoState.processingStatus})`,
                    },
                    {
                      ok: metadataValid,
                      label: metadataValid ? 'Film metadata & credits complete' : 'Complete title, synopsis (20+ chars), language, genre, country & director',
                    },
                    {
                      ok: copyrightValid,
                      label: copyrightValid ? 'Copyright ownership declarations confirmed' : 'Confirm copyright declarations in Step 8',
                    },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-2">
                      {item.ok ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2F5D46]" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#8A5A19]" />
                      )}
                      <span className={item.ok ? 'font-medium text-[#2F5D46]' : 'text-[#5C534B]'}>{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {submitError && (
              <div className="rounded-md border border-[#DFBDC2] bg-[#F2E4E6] px-4 py-3 text-xs text-[#8C2F39]">
                {submitError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={submitting || !canSubmitForApproval}
                onClick={() => handleSubmit('pending')}
                className="rounded-sm bg-[#873B45] px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFFCF7] hover:bg-[#6E2E37] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting ? 'Publishing...' : 'Publish Film'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit('draft')}
                className="rounded-sm border border-[#25211E] bg-[#FFFCF7] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#25211E] hover:bg-[#25211E] hover:text-[#FFFCF7] disabled:opacity-50"
              >
                {draftFilmId ? 'Update Draft' : 'Save as Draft'}
              </button>
              {draftFilmId && (videoState.assetId || videoState.uploadId) && !videoReady && (
                <button
                  type="button"
                  disabled={checkingStatus}
                  onClick={() => refreshVideoStatus(draftFilmId, false)}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-[#E3CFAF] bg-[#F6ECDC] px-4 py-3.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#8A5A19]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                  Verify Processing Status
                </button>
              )}
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="mt-10 flex items-center justify-between border-t border-[#DED3C6] pt-6">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#CBBCAE] bg-[#FFFCF7] px-4 py-2.5 text-xs font-medium uppercase tracking-[0.1em] text-[#5C534B] hover:text-[#25211E] disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" /> Previous
          </button>
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#766D65]">
            Step {step + 1} / {STEPS.length}
          </span>
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={goNext}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#25211E] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7] hover:bg-[#873B45]"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <span className="w-20" />
          )}
        </div>
      </div>
    </PageTransition>
  );
}
