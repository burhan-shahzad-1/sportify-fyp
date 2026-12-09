import { useEffect, useRef } from "react";
import Avatar from "./Avatar";
import type { RemoteCamera } from "../hooks/useRoomWebcam";

interface TileProps {
  name: string;
  stream: MediaStream | null;
  isLocal?: boolean;
}

function WebcamTile({ name, stream, isLocal }: TileProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = stream;
    if (stream) void el.play().catch(() => {});
    return () => {
      el.srcObject = null;
    };
  }, [stream]);

  return (
    <div className={`webcam-tile ${isLocal ? "webcam-tile--local" : ""}`}>
      {stream ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isLocal}
        />
      ) : (
        <div className="webcam-tile__placeholder">
          <Avatar name={name} size={48} />
          <span>Connecting…</span>
        </div>
      )}
      <span className="webcam-tile__name">
        {isLocal ? `${name} (You)` : name}
      </span>
    </div>
  );
}

interface WebcamStripProps {
  localName: string;
  localStream: MediaStream | null;
  cameraOn: boolean;
  remotes: RemoteCamera[];
}

export default function WebcamStrip({
  localName,
  localStream,
  cameraOn,
  remotes,
}: WebcamStripProps) {
  if (!cameraOn && remotes.length === 0) return null;

  return (
    <div className="card webcam-strip">
      <div className="webcam-strip__head">
        <h4>Live cameras</h4>
        <span className="room-chat__live">
          <span className="room-chat__dot" /> LIVE
        </span>
      </div>
      <div className="webcam-strip__grid">
        {cameraOn && (
          <WebcamTile name={localName} stream={localStream} isLocal />
        )}
        {remotes.map((r) => (
          <WebcamTile key={r.uid} name={r.displayName} stream={r.stream} />
        ))}
      </div>
    </div>
  );
}
