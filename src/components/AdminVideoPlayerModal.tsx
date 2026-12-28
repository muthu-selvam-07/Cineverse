import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { AlertCircle, X } from 'lucide-react';

interface AdminVideoPlayerModalProps {
  title: string;
  hlsUrl: string | null;
  posterUrl?: string | null;
  onClose: () => void;
}

export function AdminVideoPlayerModal({ title, hlsUrl, posterUrl, onClose }: AdminVideoPlayerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    const video = videoRef.current;
    if (!video || !hlsUrl) return;

    let hls: Hls | null = null;
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = hlsUrl;
    } else if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: true });
      hls.loadSource(hlsUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          setErrorMsg('Stream playback encountered an error. Verify the Mux asset is still available.');
        }
      });
    } else {
      setErrorMsg('HLS playback is not supported in this browser.');
    }

    return () => {
      if (hls) hls.destroy();
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [hlsUrl]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#25211E]/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl overflow-hidden rounded-md border border-[#DED3C6] bg-[#FFFCF7] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#DED3C6] bg-[#EDE4D8] px-5 py-3.5">
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#873B45]">
              Moderation Screening Room
            </p>
            <h3 className="truncate font-serif text-xl font-medium text-[#25211E]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="rounded-full p-1.5 text-[#5C534B] hover:bg-[#DED3C6] hover:text-[#25211E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="aspect-video w-full bg-[#1C1815]">
          {!hlsUrl ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-[#DED3C6]">
              <AlertCircle className="h-7 w-7 text-[#BD8068]" />
              <p className="text-sm">No active HLS stream is attached to this film.</p>
            </div>
          ) : errorMsg ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-[#DED3C6]">
              <AlertCircle className="h-7 w-7 text-[#BD8068]" />
              <p className="text-sm">{errorMsg}</p>
            </div>
          ) : (
            <video
              ref={videoRef}
              controls
              playsInline
              poster={posterUrl ?? undefined}
              className="h-full w-full"
            />
          )}
        </div>
      </div>
    </div>
  );
}
