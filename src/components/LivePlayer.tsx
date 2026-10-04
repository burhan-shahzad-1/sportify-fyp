import { useEffect, useRef, useState } from "react";
import Hls, { type ErrorData } from "hls.js";

interface LivePlayerProps {
  src: string;
  title: string;
}

export default function LivePlayer({ src, title }: LivePlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [waiting, setWaiting] = useState(true);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    let hls: Hls | null = null;
    let retryTimer: number | undefined;
    let stopped = false;

    const clearRetry = () => {
      if (retryTimer !== undefined) {
        window.clearTimeout(retryTimer);
        retryTimer = undefined;
      }
    };

    const scheduleRetry = () => {
      setWaiting(true);
      clearRetry();
      retryTimer = window.setTimeout(() => {
        if (!stopped) attach();
      }, 3000);
    };

    const attach = () => {
      if (stopped || !video) return;
      hls?.destroy();
      hls = null;
      video.removeAttribute("src");

      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        const onError = () => scheduleRetry();
        const onPlaying = () => setWaiting(false);
        video.addEventListener("error", onError, { once: true });
        video.addEventListener("playing", onPlaying, { once: true });
        video.src = src;
        video.play().catch(() => {});
        return;
      }

      if (!Hls.isSupported()) {
        setWaiting(true);
        return;
      }

      hls = new Hls({
        lowLatencyMode: true,
        liveSyncDurationCount: 3,
        manifestLoadingMaxRetry: 2,
        manifestLoadingRetryDelay: 2000,
      });
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setWaiting(false);
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_event: string, data: ErrorData) => {
        if (!data.fatal) return;
        scheduleRetry();
      });
    };

    attach();

    return () => {
      stopped = true;
      clearRetry();
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [src]);

  return (
    <div className="room-video__live">
      <video
        ref={videoRef}
        className="room-video__el"
        title={title}
        controls
        playsInline
        muted
        autoPlay
      />
      {waiting && (
        <div className="room-video__placeholder room-video__placeholder--overlay">
          <span>📡</span>
          <p>Waiting for host stream…</p>
          <small>Start streaming in OBS with this room’s server URL and stream key.</small>
        </div>
      )}
    </div>
  );
}
