import { useState } from "react";
import type { RoomIngest } from "../services/roomService";

interface ObsIngestPanelProps {
  ingest: RoomIngest;
}

async function copyText(value: string) {
  await navigator.clipboard.writeText(value);
}

export default function ObsIngestPanel({ ingest }: ObsIngestPanelProps) {
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (label: string, value: string) => {
    await copyText(value);
    setCopied(label);
    window.setTimeout(() => setCopied(null), 1600);
  };

  return (
    <div className="card obs-panel">
      <h4>OBS live ingest</h4>
      <p className="obs-panel__hint">
        Settings → Stream → Service: Custom. Keep this stream key private.
      </p>
      <div className="obs-panel__row">
        <label className="label">Server</label>
        <div className="obs-panel__copy">
          <code>{ingest.rtmpUrl}</code>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => copy("server", ingest.rtmpUrl)}
          >
            {copied === "server" ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
      <div className="obs-panel__row">
        <label className="label">Stream key</label>
        <div className="obs-panel__copy">
          <code>{ingest.streamKey}</code>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => copy("key", ingest.streamKey)}
          >
            {copied === "key" ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
    </div>
  );
}
