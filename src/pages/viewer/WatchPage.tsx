import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  ArrowLeft,
  Subtitles,
  Settings,
  AlertTriangle,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import {
  fetchFilmById,
  fetchFilmEngagementState,
  fetchSimilarFilms,
  recordPlaybackView,
  saveWatchProgress,
} from '../../services/catalogService';
import type { FilmWithRelations } from '../../types/database';
import { FilmCard } from '../../components/FilmCard';
import { EmptyState } from '../../components/EmptyState';
import { useAuth } from '../../contexts/AuthContext';
import { formatDuration, formatTimestamp } from '../../lib/format';

interface QualityLevel {
  index: number;
  label: string;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function isBenignPlayInterruption(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string };
  const msg = (e.message ?? '').toLowerCase();
  return (
    e.name === 'AbortError' ||
    e.name === 'NotAllowedError' ||
    msg.includes('interrupted by a call to pause') ||
    msg.includes('interrupted by a new load request') ||
    msg.includes('play() request was interrupted')
  );
}

export function WatchPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const controlsTimerRef = useRef<number | null>(null);
  const lastSyncRef = useRef<number>(0);
  const playAttemptRef = useRef<Promise<void> | null>(null);
  const hlsNetworkRetriesRef = useRef(0);
  const hlsMediaRetriesRef = useRef(0);

  const [film, setFilm] = useState<FilmWithRelations | null>(null);
  const [related, setRelated] = useState<FilmWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [resumePrompt, setResumePrompt] = useState<number>(0);

  // Player states
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [qualities, setQualities] = useState<QualityLevel[]>([]);
  const [currentQuality, setCurrentQuality] = useState<number>(-1);
  const [activeSubtitle, setActiveSubtitle] = useState<string>('off');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [subsOpen, setSubsOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setPlaybackError(null);
    setIsPlaying(false);
    setIsBuffering(false);
    setCurrentTime(0);
    setDuration(0);
    setBuffered(0);
    playAttemptRef.current = null;
    fetchFilmById(id)
      .then(async (found) => {
        if (!active) return;
        setFilm(found);
        if (found) {
          const [sim, eng] = await Promise.all([
            fetchSimilarFilms(found),
            fetchFilmEngagementState(found.id, found.creator_id, user?.id),
          ]);
          if (!active) return;
          setRelated(sim);
          if (eng.resumeSeconds > 15) {
            setResumePrompt(eng.resumeSeconds);
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, user?.id]);

  // Attach HLS or native MP4/HLS playback
  useEffect(() => {
    if (loading) return;
    const video = videoRef.current;
    const src = film?.hls_playback_url;
    if (!video || !src) return;

    let cancelled = false;
    setPlaybackError(null);
    setIsBuffering(false);
    setQualities([]);
    setCurrentQuality(-1);
    playAttemptRef.current = null;
    hlsNetworkRetriesRef.current = 0;
    hlsMediaRetriesRef.current = 0;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const isHls = src.includes('.m3u8');

    if (isHls && Hls.isSupported()) {
      video.removeAttribute('src');
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
      });
      hlsRef.current = hls;
      hls.loadSource(src);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        if (cancelled || hlsRef.current !== hls) return;
        const levels: QualityLevel[] = data.levels
          .map((lvl, index) => ({
            index,
            label: lvl.height ? `${lvl.height}p` : `${Math.round(lvl.bitrate / 1000)}k`,
          }))
          .sort((a, b) => parseInt(b.label) - parseInt(a.label));
        setQualities(levels);
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (cancelled || hlsRef.current !== hls || !data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && hlsNetworkRetriesRef.current < 2) {
          hlsNetworkRetriesRef.current += 1;
          hls.startLoad();
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && hlsMediaRetriesRef.current < 2) {
          hlsMediaRetriesRef.current += 1;
          hls.recoverMediaError();
          return;
        }
        setIsBuffering(false);
        setIsPlaying(false);
        setPlaybackError('Adaptive stream failed to load. Please retry or check video host status.');
      });
    } else {
      video.src = src;
    }

    return () => {
      cancelled = true;
      playAttemptRef.current = null;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [film?.hls_playback_url, loading, retryNonce]);

  // Toggle WebVTT subtitle tracks
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const tracks = video.textTracks;
    for (let i = 0; i < tracks.length; i++) {
      tracks[i].mode = activeSubtitle === tracks[i].language ? 'showing' : 'hidden';
    }
  }, [activeSubtitle, film?.subtitles]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const video = videoRef.current;
      if (!video) return;

      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleMute();
      } else if (e.key === 'ArrowRight') {
        video.currentTime = Math.min(video.duration || 0, video.currentTime + 10);
      } else if (e.key === 'ArrowLeft') {
        video.currentTime = Math.max(0, video.currentTime - 10);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      if (controlsTimerRef.current) window.clearTimeout(controlsTimerRef.current);
    };
  }, []);

  const revealControls = () => {
    setControlsVisible(true);
    if (controlsTimerRef.current) window.clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setControlsVisible(false);
        setSettingsOpen(false);
        setSubsOpen(false);
      }
    }, 3000);
  };

  const safePlay = () => {
    const video = videoRef.current;
    if (!video || playAttemptRef.current || !video.paused) return;

    setPlaybackError(null);
    setIsBuffering(true);

    const attempt = video.play();
    if (attempt && typeof attempt.then === 'function') {
      playAttemptRef.current = attempt;
      attempt
        .then(() => {
          if (playAttemptRef.current === attempt) {
            playAttemptRef.current = null;
          }
        })
        .catch((err: unknown) => {
          if (playAttemptRef.current === attempt) {
            playAttemptRef.current = null;
          }
          setIsBuffering(false);
          if (isBenignPlayInterruption(err)) {
            return;
          }
          const message =
            err instanceof Error && err.message
              ? err.message
              : 'Unable to start video playback.';
          setPlaybackError(message);
        });
    } else {
      setIsBuffering(false);
    }
  };

  const safePause = () => {
    const video = videoRef.current;
    if (!video) return;
    playAttemptRef.current = null;
    setIsBuffering(false);
    if (!video.paused) {
      video.pause();
    }
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused && !playAttemptRef.current) {
      safePlay();
    } else {
      safePause();
    }
  };

  const handleRetry = () => {
    setPlaybackError(null);
    setIsPlaying(false);
    setIsBuffering(true);
    playAttemptRef.current = null;
    setRetryNonce((n) => n + 1);
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  const handleVolumeChange = (next: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = next;
    video.muted = next === 0;
    setVolume(next);
    setIsMuted(next === 0);
  };

  const handleSeek = (next: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = next;
    setCurrentTime(next);
  };

  const handleSpeedChange = (speed: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = speed;
    setPlaybackRate(speed);
  };

  const handleQualityChange = (levelIndex: number) => {
    if (!hlsRef.current) return;
    hlsRef.current.currentLevel = levelIndex;
    setCurrentQuality(levelIndex);
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await el.requestFullscreen();
    }
  };

  const syncTelemetry = (force = false, isEnded = false) => {
    if (!film) return;
    const video = videoRef.current;
    if (!video) return;
    const now = Date.now();
    if (!force && now - lastSyncRef.current < 8000) return;
    lastSyncRef.current = now;

    const total = Math.round(video.duration || film.duration_seconds || 1);
    const watched = isEnded ? total : Math.round(video.currentTime);

    if (film.status === 'approved' && watched >= 3) {
      recordPlaybackView({
        filmId: film.id,
        watchedSeconds: watched,
        durationSeconds: total,
      }).catch(() => {});
    }

    if (user && watched >= 3) {
      saveWatchProgress({
        userId: user.id,
        filmId: film.id,
        progressSeconds: watched,
        durationSeconds: total,
      }).catch(() => {});
    }
  };

  useEffect(() => {
    const flush = () => syncTelemetry(true);
    const onVis = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVis);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [film?.id, user?.id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-10">
        <div className="skeleton aspect-video w-full rounded-[8px]" />
      </div>
    );
  }

  if (!film) {
    return (
      <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
        <EmptyState
          eyebrow="Screening Room"
          title="Film unavailable"
          description="This short film could not be loaded."
          action={
            <Link
              to="/"
              className="rounded-sm bg-[#873B45] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#FFFCF7] hover:bg-[#6E2E37]"
            >
              Back Home
            </Link>
          }
        />
      </div>
    );
  }

  const hasStream = Boolean(film.hls_playback_url);

  return (
    <div className="min-h-screen bg-[#F5F0E8] pb-16">
      {/* Top screening bar */}
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-10">
        <Link
          to={`/film/${film.id}`}
          className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#5C534B] transition-colors hover:text-[#873B45]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Details</span>
        </Link>
        <div className="hidden text-right sm:block">
          <p className="font-serif text-xl font-medium leading-tight text-[#25211E]">{film.title}</p>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#766D65]">
            Dir. {film.director} · {film.release_year}
          </p>
        </div>
      </div>

      {/* Player Stage */}
      <div className="mx-auto max-w-[1440px] px-0 sm:px-8 lg:px-10">
        <div
          ref={containerRef}
          onMouseMove={revealControls}
          onMouseLeave={() => isPlaying && setControlsVisible(false)}
          className="relative aspect-video w-full overflow-hidden border-y border-[#DED3C6] bg-black shadow-[0_24px_60px_-24px_rgba(23,23,23,0.3)] sm:rounded-[8px] sm:border"
        >
          {hasStream ? (
            <>
              <video
                ref={videoRef}
                poster={film.thumbnail_url || film.poster_url || undefined}
                crossOrigin="anonymous"
                playsInline
                onClick={togglePlay}
                onPlay={() => {
                  setPlaybackError(null);
                  setIsPlaying(true);
                  syncTelemetry(true);
                  revealControls();
                }}
                onPlaying={() => {
                  setPlaybackError(null);
                  setIsPlaying(true);
                  setIsBuffering(false);
                }}
                onWaiting={() => {
                  setIsBuffering(true);
                }}
                onCanPlay={() => {
                  setIsBuffering(false);
                }}
                onPause={() => {
                  setIsPlaying(false);
                  setIsBuffering(false);
                  setControlsVisible(true);
                  syncTelemetry(true);
                }}
                onLoadedMetadata={(e) => {
                  setDuration((e.target as HTMLVideoElement).duration || film.duration_seconds);
                }}
                onTimeUpdate={(e) => {
                  const v = e.target as HTMLVideoElement;
                  setCurrentTime(v.currentTime);
                  if (v.buffered.length > 0) {
                    setBuffered(v.buffered.end(v.buffered.length - 1));
                  }
                  syncTelemetry(false);
                }}
                onEnded={() => {
                  setIsPlaying(false);
                  setIsBuffering(false);
                  setControlsVisible(true);
                  syncTelemetry(true, true);
                }}
                onError={(e) => {
                  const mediaErr = (e.currentTarget as HTMLVideoElement).error;
                  if (!mediaErr || mediaErr.code === MediaError.MEDIA_ERR_ABORTED) return;
                  setIsBuffering(false);
                  setIsPlaying(false);
                  setPlaybackError(
                    mediaErr.code === MediaError.MEDIA_ERR_NETWORK
                      ? 'Network error interrupted video playback. Please retry.'
                      : mediaErr.code === MediaError.MEDIA_ERR_DECODE
                        ? 'Video decoding failed. Please retry playback.'
                        : 'This video stream could not be played in your browser.'
                  );
                }}
                className="h-full w-full cursor-pointer object-contain"
              >
                {film.subtitles?.map((track) => (
                  <track
                    key={track.code}
                    kind="subtitles"
                    src={track.url}
                    srcLang={track.code}
                    label={track.language}
                  />
                ))}
              </video>

              {/* Resume Watching Prompt */}
              {resumePrompt > 15 && currentTime < 5 && (
                <div className="absolute left-6 top-6 z-20 flex items-center gap-3 rounded-sm border border-[#DED3C6] bg-[#FFFCF7]/95 px-4 py-2.5 text-xs shadow-lg">
                  <span className="text-[#25211E]">
                    Continue from <strong className="text-[#873B45]">{formatTimestamp(resumePrompt)}</strong>?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      handleSeek(resumePrompt);
                      setResumePrompt(0);
                      safePlay();
                    }}
                    className="rounded-sm bg-[#873B45] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#FFFCF7] hover:bg-[#6E2E37]"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    onClick={() => setResumePrompt(0)}
                    className="text-[#5C534B] hover:text-[#25211E]"
                  >
                    Start Over
                  </button>
                </div>
              )}

              {/* Playback error overlay */}
              {playbackError && (
                <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#25211E]/92 p-6 text-center">
                  <AlertTriangle className="mb-3 h-8 w-8 text-[#E3B4A3]" />
                  <p className="font-serif text-2xl text-[#FFFCF7]">Stream Unavailable</p>
                  <p className="mt-2 max-w-md text-sm text-[#FFFCF7]/75">{playbackError}</p>
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="mt-5 inline-flex items-center gap-2 rounded-sm bg-[#873B45] px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#FFFCF7] transition-colors hover:bg-[#6E2E37]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Retry Playback</span>
                  </button>
                </div>
              )}

              {/* Subtle buffering spinner while playing */}
              {isPlaying && isBuffering && !playbackError && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-black/55 text-[#FFFCF7]">
                    <Loader2 className="h-7 w-7 animate-spin" />
                  </span>
                </div>
              )}

              {/* Center Play Button when paused */}
              {!isPlaying && !playbackError && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    safePlay();
                  }}
                  aria-label={isBuffering ? 'Loading film' : 'Play film'}
                  className="absolute inset-0 z-10 flex items-center justify-center bg-black/25 transition-colors hover:bg-black/35"
                >
                  <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#873B45] text-[#FFFCF7] shadow-xl transition-transform hover:scale-105">
                    {isBuffering ? (
                      <Loader2 className="h-7 w-7 animate-spin text-[#FFFCF7]" />
                    ) : (
                      <Play className="ml-1 h-8 w-8 fill-current" />
                    )}
                  </span>
                </button>
              )}

              {/* Bottom Controls Bar */}
              <div
                className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-4 pb-4 pt-12 transition-opacity duration-300 sm:px-6 ${
                  controlsVisible || !isPlaying ? 'opacity-100' : 'pointer-events-none opacity-0'
                }`}
              >
                {/* Seek bar with buffer */}
                <div className="relative mb-3 flex items-center">
                  <div className="pointer-events-none absolute inset-x-0 h-[3px] rounded-full bg-[#FFFCF7]/25">
                    <div
                      className="h-full rounded-full bg-[#FFFCF7]/45"
                      style={{ width: duration > 0 ? `${(buffered / duration) * 100}%` : '0%' }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-[#873B45]"
                      style={{ width: duration > 0 ? `${(currentTime / duration) * 100}%` : '0%' }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={duration || 1}
                    step={0.1}
                    value={currentTime}
                    onChange={(e) => handleSeek(Number(e.target.value))}
                    aria-label="Seek timeline"
                    className="cine-range relative z-10 w-full opacity-0 hover:opacity-100 focus:opacity-100"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  {/* Left controls */}
                  <div className="flex items-center gap-3 sm:gap-4">
                    <button
                      type="button"
                      onClick={togglePlay}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      className="text-[#FFFCF7] hover:text-[#E3B4A3]"
                    >
                      {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 fill-current" />}
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={toggleMute}
                        aria-label={isMuted ? 'Unmute' : 'Mute'}
                        className="text-[#FFFCF7] hover:text-[#E3B4A3]"
                      >
                        {isMuted || volume === 0 ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={isMuted ? 0 : volume}
                        onChange={(e) => handleVolumeChange(Number(e.target.value))}
                        aria-label="Volume"
                        className="cine-range hidden w-20 sm:block"
                      />
                    </div>

                    <span className="font-mono text-xs text-[#FFFCF7]/90">
                      {formatTimestamp(currentTime)} <span className="text-[#FFFCF7]/55">/ {formatTimestamp(duration)}</span>
                    </span>
                  </div>

                  {/* Right controls */}
                  <div className="relative flex items-center gap-3">
                    {/* Subtitles Menu */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setSubsOpen((v) => !v);
                          setSettingsOpen(false);
                        }}
                        aria-label="Subtitles"
                        className={`p-1 transition-colors ${
                          activeSubtitle !== 'off' ? 'text-[#E3B4A3]' : 'text-[#FFFCF7] hover:text-[#E3B4A3]'
                        }`}
                      >
                        <Subtitles className="h-5 w-5" />
                      </button>
                      {subsOpen && (
                        <div className="absolute bottom-10 right-0 min-w-[168px] rounded-md border border-[#DED3C6] bg-[#FFFCF7] p-2 text-[#25211E] shadow-2xl">
                          <p className="px-2 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-[#766D65]">
                            Subtitles
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSubtitle('off');
                              setSubsOpen(false);
                            }}
                            className={`block w-full rounded-sm px-2 py-1.5 text-left text-xs ${
                              activeSubtitle === 'off' ? 'bg-[#F2E4E6] font-medium text-[#873B45]' : 'text-[#5C534B] hover:bg-[#F5F0E8]'
                            }`}
                          >
                            Off
                          </button>
                          {(film.subtitles ?? []).length === 0 ? (
                            <p className="px-2 py-1.5 text-[11px] text-[#766D65]">No tracks uploaded</p>
                          ) : (
                            film.subtitles.map((t) => (
                              <button
                                key={t.code}
                                type="button"
                                onClick={() => {
                                  setActiveSubtitle(t.code);
                                  setSubsOpen(false);
                                }}
                                className={`block w-full rounded-sm px-2 py-1.5 text-left text-xs ${
                                  activeSubtitle === t.code ? 'bg-[#F2E4E6] font-medium text-[#873B45]' : 'text-[#5C534B] hover:bg-[#F5F0E8]'
                                }`}
                              >
                                {t.language}
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>

                    {/* Speed & Quality Menu */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen((v) => !v);
                          setSubsOpen(false);
                        }}
                        aria-label="Playback settings"
                        className="p-1 text-[#FFFCF7] hover:text-[#E3B4A3]"
                      >
                        <Settings className="h-5 w-5" />
                      </button>
                      {settingsOpen && (
                        <div className="absolute bottom-10 right-0 min-w-[208px] rounded-md border border-[#DED3C6] bg-[#FFFCF7] p-3 text-[#25211E] shadow-2xl">
                          <p className="mb-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-[#766D65]">
                            Playback Speed
                          </p>
                          <div className="grid grid-cols-3 gap-1">
                            {SPEED_OPTIONS.map((sp) => (
                              <button
                                key={sp}
                                type="button"
                                onClick={() => handleSpeedChange(sp)}
                                className={`rounded-sm border px-2 py-1 font-mono text-[11px] ${
                                  playbackRate === sp
                                    ? 'border-[#873B45] bg-[#F2E4E6] font-medium text-[#873B45]'
                                    : 'border-[#DED3C6] text-[#5C534B] hover:text-[#25211E]'
                                }`}
                              >
                                {sp}x
                              </button>
                            ))}
                          </div>

                          {qualities.length > 0 && (
                            <div className="mt-3 border-t border-[#DED3C6] pt-3">
                              <p className="mb-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-[#766D65]">
                                Stream Quality
                              </p>
                              <button
                                type="button"
                                onClick={() => handleQualityChange(-1)}
                                className={`block w-full rounded-sm px-2 py-1 text-left text-xs ${
                                  currentQuality === -1 ? 'bg-[#F2E4E6] font-medium text-[#873B45]' : 'text-[#5C534B] hover:bg-[#F5F0E8]'
                                }`}
                              >
                                Auto (Adaptive)
                              </button>
                              {qualities.map((q) => (
                                <button
                                  key={q.index}
                                  type="button"
                                  onClick={() => handleQualityChange(q.index)}
                                  className={`block w-full rounded-sm px-2 py-1 text-left text-xs ${
                                    currentQuality === q.index ? 'bg-[#F2E4E6] font-medium text-[#873B45]' : 'text-[#5C534B] hover:bg-[#F5F0E8]'
                                  }`}
                                >
                                  {q.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      aria-label="Toggle fullscreen"
                      className="p-1 text-[#FFFCF7] hover:text-[#E3B4A3]"
                    >
                      {isFullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center bg-[#F5F0E8] p-8 text-center">
              <AlertTriangle className="mb-3 h-8 w-8 text-[#873B45]" />
              <h2 className="font-serif text-3xl font-medium text-[#25211E]">Video Stream Not Ready</h2>
              <p className="mt-2 max-w-md text-sm text-[#5C534B]">
                Status: <span className="font-mono font-medium uppercase text-[#873B45]">{film.processing_status}</span>. Once Mux or Cloudflare Stream finishes encoding and delivers the HLS playback URL, this screening plays automatically.
              </p>
              <Link
                to={`/film/${film.id}`}
                className="mt-6 rounded-sm border border-[#25211E] bg-[#FFFCF7] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#25211E] hover:bg-[#25211E] hover:text-[#FFFCF7]"
              >
                Return to Film Page
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Film Info Strip + Related Films */}
      <div className="mx-auto max-w-[1440px] px-5 pt-10 sm:px-8 lg:px-10">
        <div className="cv-card grid gap-8 p-6 sm:p-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#873B45]">
              Directed by {film.director} · {film.language?.name} · {film.genre?.name} · {formatDuration(film.duration_seconds)}
            </p>
            <h1 className="mt-2 font-serif text-[34px] font-medium text-[#25211E] sm:text-[42px]">{film.title}</h1>
            <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-[#5C534B]">{film.description}</p>
          </div>
          <div className="flex flex-col justify-center gap-3 lg:col-span-4 lg:items-end">
            <Link
              to={`/film/${film.id}`}
              className="rounded-sm border border-[#25211E] bg-[#FFFCF7] px-5 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#25211E] transition-colors hover:bg-[#873B45] hover:border-[#873B45] hover:text-[#FFFCF7]"
            >
              Reviews &amp; Credits →
            </Link>
          </div>
        </div>

        <div className="mt-14 border-t border-[#DED3C6] pt-12">
          <div className="mb-8 border-b border-[#DED3C6] pb-4">
            <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-[#873B45]">
              Continue Exploring
            </p>
            <h2 className="mt-1.5 font-serif text-[32px] font-medium text-[#25211E] sm:text-[38px]">
              Related Short Films
            </h2>
          </div>
          {related.length === 0 ? (
            <p className="text-sm text-[#766D65]">No related films available yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {related.map((item) => (
                <FilmCard key={item.id} film={item} fluid />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
