import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize2, Video, CheckCircle2 } from 'lucide-react';

interface DemonstrationVideoPlayerProps {
  videoUrl: string;
  productName: string;
  modelNumber?: string | null;
}

/**
 * Extracts YouTube video ID from various supported formats:
 * - https://www.youtube.com/watch?v=...
 * - https://youtu.be/...
 * - https://www.youtube.com/embed/...
 * - https://www.youtube.com/shorts/...
 */
export function extractYoutubeId(url: string): string | null {
  if (!url) return null;
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?.*v=|embed\/|v\/|shorts\/)|youtu\.be\/)([\w-]{11})/i
  );
  return match ? match[1] : null;
}

/**
 * Determines whether the URL points directly to an HTML5 video file (.mp4, .webm, .ogg)
 */
export function isDirectVideo(url: string): boolean {
  if (!url) return false;
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url) || url.startsWith('/videos/');
}

export const DemonstrationVideoPlayer: React.FC<DemonstrationVideoPlayerProps> = ({
  videoUrl,
  productName,
  modelNumber,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [isInViewport, setIsInViewport] = useState<boolean>(false);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);
  const [iframeLoaded, setIframeLoaded] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const ytId = extractYoutubeId(videoUrl);
  const isDirect = isDirectVideo(videoUrl);
  const isPlayable = Boolean(ytId || isDirect);

  // Send control command to YouTube iframe via postMessage
  const sendYoutubeCommand = useCallback((func: string, args: unknown[] = []) => {
    if (!iframeRef.current || !iframeRef.current.contentWindow) return;
    try {
      iframeRef.current.contentWindow.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        '*'
      );
    } catch (err) {
      console.warn('YouTube postMessage warning:', err);
    }
  }, []);

  // Play handler
  const handlePlay = useCallback(() => {
    if (ytId) {
      sendYoutubeCommand('playVideo');
      setIsPlaying(true);
    } else if (isDirect && videoRef.current) {
      videoRef.current
        .play()
        .then(() => {
          setIsPlaying(true);
          setErrorMessage(null);
        })
        .catch((err) => {
          console.warn('HTML5 video autoplay deferred:', err);
          setIsPlaying(false);
        });
    }
  }, [ytId, isDirect, sendYoutubeCommand]);

  // Pause handler
  const handlePause = useCallback(() => {
    if (ytId) {
      sendYoutubeCommand('pauseVideo');
      setIsPlaying(false);
    } else if (isDirect && videoRef.current) {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  }, [ytId, isDirect, sendYoutubeCommand]);

  // Toggle Mute / Unmute
  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    setHasInteracted(true);

    if (ytId) {
      sendYoutubeCommand(nextMuted ? 'mute' : 'unMute');
    } else if (isDirect && videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  // Toggle Manual Play / Pause
  const togglePlay = () => {
    setHasInteracted(true);
    if (isPlaying) {
      handlePause();
    } else {
      handlePlay();
    }
  };

  // Fullscreen toggle
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Scroll-based Viewport Observation via IntersectionObserver
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !isPlayable) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;

        // When approximately 50% or more of the video container is visible in viewport
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
          setIsInViewport(true);
          handlePlay();
        } else if (!entry.isIntersecting || entry.intersectionRatio < 0.2) {
          // When scrolled away (< 20% visible or out of view)
          setIsInViewport(false);
          handlePause();
        }
      },
      {
        threshold: [0, 0.2, 0.5, 0.8, 1.0],
      }
    );

    observer.observe(container);

    return () => {
      observer.disconnect();
      // Ensure video stops when navigating to another product page
      if (ytId) {
        sendYoutubeCommand('pauseVideo');
      } else if (isDirect && videoRef.current) {
        videoRef.current.pause();
      }
    };
  }, [videoUrl, isPlayable, ytId, isDirect, handlePlay, handlePause, sendYoutubeCommand]);

  // When YouTube iframe finishes initial load, apply initial muted state
  const handleIframeLoad = () => {
    setIframeLoaded(true);
    // Send initial muted command to comply with browser autoplay policy
    sendYoutubeCommand('mute');
    if (isInViewport) {
      handlePlay();
    }
  };

  if (!isPlayable) {
    return null;
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const embedUrl = ytId
    ? `https://www.youtube-nocookie.com/embed/${ytId}?enablejsapi=1&autoplay=1&mute=1&playsinline=1&rel=0&controls=1&origin=${encodeURIComponent(
        origin
      )}`
    : '';

  return (
    <div
      ref={containerRef}
      className="card overflow-hidden border border-[#E5E5E5] rounded bg-white shadow-sm transition-all"
    >
      {/* Header with Title and Real-time Status Badge */}
      <div className="p-4 sm:p-5 border-b border-[#E5E5E5] bg-[#F5F5F5] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <span className="eyebrow flex items-center gap-1.5 text-xs text-[#525252]">
              <Video className="w-3.5 h-3.5 text-[#171717]" />
              Machine Demonstration
            </span>
            <span className="text-[11px] font-mono text-[#525252] bg-white px-2 py-0.5 rounded border border-[#E5E5E5]">
              {ytId ? 'YouTube HD Player' : 'Direct MP4 Stream'}
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-bold text-[#171717]">
            {productName} {modelNumber ? `(${modelNumber})` : ''}
          </h3>
        </div>

        {/* Real-time Status & Quick Controls */}
        <div className="flex items-center gap-2">
          {/* Scroll Status Indicator */}
          <div
            className={`flex items-center space-x-1.5 px-2.5 py-1 rounded text-[11px] font-mono font-medium border transition-colors ${
              isPlaying
                ? 'bg-[#171717] text-white border-[#171717]'
                : 'bg-white text-[#525252] border-[#E5E5E5]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isPlaying
                  ? 'bg-emerald-400 animate-pulse'
                  : isInViewport
                  ? 'bg-amber-400'
                  : 'bg-gray-300'
              }`}
            />
            <span>
              {isPlaying
                ? isMuted
                  ? 'Auto-Playing (Muted)'
                  : 'Playing with Sound'
                : isInViewport
                ? 'Ready in View'
                : 'Paused (Scrolled Away)'}
            </span>
          </div>

          {/* Sound Mute / Unmute Button */}
          <button
            type="button"
            onClick={toggleMute}
            className={`btn btn-sm inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border transition-colors ${
              isMuted
                ? 'bg-white text-[#171717] border-[#E5E5E5] hover:bg-[#F5F5F5]'
                : 'bg-[#171717] text-white border-[#171717] hover:bg-[#333333]'
            }`}
            title={isMuted ? 'Click to enable audio (Unmute)' : 'Click to mute audio'}
          >
            {isMuted ? (
              <>
                <VolumeX className="w-3.5 h-3.5 text-[#525252]" />
                <span className="hidden sm:inline">Unmute Audio</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-white" />
                <span className="hidden sm:inline">Mute Audio</span>
              </>
            )}
          </button>

          {/* Manual Play / Pause Button */}
          <button
            type="button"
            onClick={togglePlay}
            className="btn btn-outline btn-sm p-1.5 rounded"
            title={isPlaying ? 'Pause video' : 'Play video'}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 text-[#171717]" />
            ) : (
              <Play className="w-3.5 h-3.5 text-[#171717]" />
            )}
          </button>

          {/* Fullscreen Button */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="btn btn-outline btn-sm p-1.5 rounded"
            title="Toggle fullscreen"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#171717]" />
          </button>
        </div>
      </div>

      {/* Video Container (16:9 Aspect Ratio) */}
      <div className="relative aspect-video w-full bg-black overflow-hidden flex items-center justify-center">
        {/* YouTube IFrame Player */}
        {ytId && (
          <iframe
            ref={iframeRef}
            src={embedUrl}
            title={`${productName} Video Demonstration`}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            onLoad={handleIframeLoad}
          />
        )}

        {/* HTML5 Direct Video Player */}
        {isDirect && (
          <video
            ref={videoRef}
            src={videoUrl}
            playsInline
            muted={isMuted}
            loop
            controls
            className="w-full h-full object-contain"
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
          />
        )}

        {/* Initial Autoplay Sound Notice Toast (fades after interaction) */}
        {!hasInteracted && isPlaying && isMuted && (
          <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-sm pointer-events-none z-10 animate-fade-in">
            <div className="bg-[#171717]/90 backdrop-blur text-white text-[11px] px-3 py-2 rounded shadow-lg flex items-center gap-2 border border-white/10">
              <VolumeX className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Autoplaying in silence. Click <strong>Unmute Audio</strong> above for sound.</span>
            </div>
          </div>
        )}

        {/* Error notification if playback failed */}
        {errorMessage && (
          <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-6 text-center text-white z-20">
            <div className="space-y-2 max-w-md">
              <p className="text-xs text-red-400">{errorMessage}</p>
              <button
                type="button"
                onClick={handlePlay}
                className="btn btn-sm bg-white text-[#171717] font-bold"
              >
                Click to Retry Playback
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Footer Info & Operational Note */}
      <div className="p-3 bg-[#F5F5F5] border-t border-[#E5E5E5] flex flex-wrap items-center justify-between text-xs text-[#525252] gap-2">
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Automatic scroll-based playback active: video plays when in view and pauses when scrolled away.</span>
        </span>
        <span className="font-mono text-[11px] text-[#525252]">
          HSMLE Equipment Inspection Archive
        </span>
      </div>
    </div>
  );
};

