import { randomBytes } from "crypto";
import { config } from "../config.js";

export function generateStreamKey() {
  return randomBytes(12).toString("hex");
}

export function playbackUrlFor(streamKey) {
  return `${config.mediaHlsBaseUrl}/${streamKey}/index.m3u8`;
}

export function ingestFor(streamKey) {
  return {
    rtmpUrl: config.mediaRtmpUrl,
    streamKey,
    playbackUrl: playbackUrlFor(streamKey),
  };
}

export function resolveStreamMode(streamMode, contentId) {
  if (streamMode === "live" || streamMode === "youtube" || streamMode === "none") {
    return streamMode;
  }
  return contentId ? "youtube" : "none";
}

export function applyStreamFields(room, { streamMode, contentId } = {}) {
  const mode = resolveStreamMode(
    streamMode ?? room.streamMode,
    contentId !== undefined ? contentId : room.contentId
  );
  room.streamMode = mode;
  if (mode === "live") {
    if (!room.liveStreamKey) room.liveStreamKey = generateStreamKey();
    room.livePlaybackUrl = playbackUrlFor(room.liveStreamKey);
    room.contentId = "";
  } else if (mode === "youtube") {
    if (contentId !== undefined) room.contentId = contentId || "";
  } else {
    room.contentId = "";
  }
  return mode;
}
