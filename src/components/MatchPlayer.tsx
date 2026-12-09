import { useEffect, useRef, type ReactNode } from "react";
import Icon from "./Icon";

export type MatchPlayerStatus = "offline" | "connecting" | "live" | "preview";

interface MatchPlayerProps {
  title: string;
  stream: MediaStream | null;
  frameUrl?: string | null;
  needsSoundTap?: boolean;
  onEnableSound?: () => void;
  status: MatchPlayerStatus;
  detail?: string | null;
  actions?: ReactNode;
}

export default function MatchPlayer({
  title,
  stream,
  frameUrl,
  needsSoundTap,
  onEnableSound,
  status,
  detail,
  actions,
}: MatchPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const showingVideo = (status === "live" || status === "preview") && Boolean(stream);
  const showingFrame = status === "live" && Boolean(frameUrl) && !stream;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = showingVideo ? stream : null;
    if (showingVideo) {
      video.play().catch(() => {});
    }
  }, [showingVideo, stream]);

  return (
    <div className="room-video__live" data-match-status={status}>
      {showingVideo && (
        <video
          ref={videoRef}
          className="room-video__el"
          title={title}
          autoPlay
          playsInline
          muted
          controls
        />
      )}
      {showingFrame && (
        <img className="room-video__el" src={frameUrl ?? undefined} alt={title} />
      )}
      {needsSoundTap && onEnableSound && (
        <button type="button" className="btn btn--primary btn--sm match-player__sound" onClick={onEnableSound}>
          Tap for sound
        </button>
      )}
      {status === "preview" && showingVideo && (
        <span className="match-player__tag">Preview</span>
      )}
      {!showingVideo && !showingFrame && (
        <div className="room-video__placeholder">
          <span><Icon name={status === "connecting" ? "clock" : "signal"} size={26} /></span>
          <p>
            {status === "connecting" ? "Connecting to host…" : "Stream is offline"}
          </p>
          {detail && <small>{detail}</small>}
          {actions}
        </div>
      )}
    </div>
  );
}
