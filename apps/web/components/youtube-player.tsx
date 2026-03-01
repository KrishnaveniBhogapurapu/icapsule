'use client';

import { useEffect, useRef } from 'react';

type YoutubePlayerProps = {
  videoId: string;
  autoplay?: boolean;
  onEnded?: () => void;
  layout?: 'aspect' | 'fill';
};

type YoutubePlayerInstance = {
  destroy: () => void;
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
};

type YoutubeApi = {
  Player: new (
    element: HTMLElement,
    config: {
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YoutubePlayerInstance }) => void;
        onStateChange?: (event: { data: number }) => void;
      };
    },
  ) => YoutubePlayerInstance;
  PlayerState: {
    ENDED: number;
  };
};

declare global {
  interface Window {
    YT?: YoutubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let youtubeIframeApiPromise: Promise<YoutubeApi> | null = null;

function loadYoutubeIframeApi() {
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (youtubeIframeApiPromise) {
    return youtubeIframeApiPromise;
  }

  youtubeIframeApiPromise = new Promise<YoutubeApi>((resolve, reject) => {
    const scriptId = 'youtube-iframe-api';
    const existingScript = document.getElementById(scriptId) as HTMLScriptElement | null;

    const handleReady = () => {
      if (!window.YT?.Player) {
        reject(new Error('YouTube Iframe API failed to load'));
        return;
      }
      resolve(window.YT);
    };

    if (existingScript) {
      const previousReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previousReady?.();
        handleReady();
      };
      return;
    }

    const script = document.createElement('script');
    script.id = scriptId;
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => reject(new Error('Failed to load YouTube Iframe API script'));

    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previousReady?.();
      handleReady();
    };

    document.body.appendChild(script);
  });

  return youtubeIframeApiPromise;
}

export function YoutubePlayer({ videoId, autoplay = false, onEnded, layout = 'aspect' }: YoutubePlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YoutubePlayerInstance | null>(null);

  useEffect(() => {
    let cancelled = false;

    const mountPlayer = async () => {
      if (!hostRef.current) return;

      const yt = await loadYoutubeIframeApi();
      if (cancelled || !hostRef.current) return;

      if (playerRef.current) {
        playerRef.current.destroy();
        playerRef.current = null;
      }

      playerRef.current = new yt.Player(hostRef.current, {
        videoId,
        playerVars: {
          autoplay: autoplay ? 1 : 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onReady: (event) => {
            if (autoplay) {
              event.target.playVideo();
            }
          },
          onStateChange: (event) => {
            if (event.data === yt.PlayerState.ENDED) {
              onEnded?.();
            }
          },
        },
      });
    };

    void mountPlayer();

    return () => {
      cancelled = true;
      if (playerRef.current) {
        playerRef.current.destroy();
        playerRef.current = null;
      }
    };
  }, [videoId, autoplay, onEnded]);

  useEffect(() => {
    if (autoplay && playerRef.current) {
      playerRef.current.playVideo();
    }
  }, [autoplay, videoId]);

  const containerClassName =
    layout === 'fill'
      ? 'h-full min-h-[320px] w-full overflow-hidden rounded-xl border border-slate-800 bg-black'
      : 'aspect-video w-full overflow-hidden rounded-xl border border-slate-800 bg-black';

  return (
    <div className={containerClassName}>
      <div className="h-full w-full" ref={hostRef} />
    </div>
  );
}
