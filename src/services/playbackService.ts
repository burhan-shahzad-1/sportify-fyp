import { getSocket } from "../lib/socket";
import type { PlaybackState } from "../types";

export function helloPlayback(roomId: string) {
  getSocket().emit("playback:hello", { roomId });
}

export function publishPlayback(
  roomId: string,
  videoId: string,
  seconds: number,
  playing: boolean
) {
  getSocket().emit("playback:update", { roomId, videoId, seconds, playing });
}

export function subscribeToPlayback(
  roomId: string,
  cb: (state: PlaybackState) => void
): () => void {
  const socket = getSocket();
  const onState = (state: PlaybackState) => {
    if (!state || state.roomId !== roomId) return;
    cb(state);
  };
  socket.on("playback:state", onState);
  helloPlayback(roomId);
  return () => {
    socket.off("playback:state", onState);
  };
}
