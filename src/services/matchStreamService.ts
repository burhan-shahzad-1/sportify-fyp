import { getSocket } from "../lib/socket";
import type { MatchSignal, MatchStatus, WebcamSignalKind } from "../types";

type Ack = {
  ok?: boolean;
  error?: string;
  viewers?: string[];
  live?: boolean;
  hostUid?: string | null;
};

function emitAck(event: string, payload: unknown): Promise<Ack> {
  return new Promise((resolve, reject) => {
    getSocket()
      .timeout(8000)
      .emit(event, payload, (err: Error | null, res: Ack = {}) => {
        if (err) {
          reject(err);
          return;
        }
        if (res.error) {
          reject(new Error(res.error));
          return;
        }
        resolve(res);
      });
  });
}

export function subscribeToMatchStatus(
  roomId: string,
  cb: (status: MatchStatus) => void
): () => void {
  const socket = getSocket();
  const onStatus = (status: MatchStatus) => {
    if (status.roomId !== roomId) return;
    cb(status);
  };
  socket.on("match:status", onStatus);
  return () => {
    socket.off("match:status", onStatus);
  };
}

export function subscribeToMatchViewers(
  roomId: string,
  handlers: {
    onJoined: (socketId: string) => void;
    onLeft: (socketId: string) => void;
  }
): () => void {
  const socket = getSocket();
  const onJoined = (payload: { roomId?: string; socketId?: string }) => {
    if (payload.roomId !== roomId || !payload.socketId) return;
    handlers.onJoined(payload.socketId);
  };
  const onLeft = (payload: { roomId?: string; socketId?: string }) => {
    if (payload.roomId !== roomId || !payload.socketId) return;
    handlers.onLeft(payload.socketId);
  };
  socket.on("match:viewer-joined", onJoined);
  socket.on("match:viewer-left", onLeft);
  return () => {
    socket.off("match:viewer-joined", onJoined);
    socket.off("match:viewer-left", onLeft);
  };
}

export function subscribeToMatchSignals(
  roomId: string,
  onAdded: (signal: MatchSignal) => void
): () => void {
  const socket = getSocket();
  const onSignal = (signal: MatchSignal) => {
    if (signal.roomId && signal.roomId !== roomId) return;
    if (signal.to !== getSocket().id) return;
    onAdded(signal);
  };
  socket.on("match:signal", onSignal);
  return () => {
    socket.off("match:signal", onSignal);
  };
}

export async function helloMatch(roomId: string): Promise<MatchStatus> {
  const res = await emitAck("match:hello", { roomId });
  return {
    roomId,
    live: Boolean(res.live),
    hostUid: typeof res.hostUid === "string" ? res.hostUid : null,
  };
}

export async function startMatch(roomId: string): Promise<string[]> {
  const res = await emitAck("match:start", { roomId });
  return res.viewers ?? [];
}

export async function stopMatch(roomId: string): Promise<void> {
  await emitAck("match:stop", { roomId });
}

/** Tab close cannot wait for an ack. The server also ends the match on disconnect. */
export function stopMatchNow(roomId: string): void {
  getSocket().emit("match:stop", { roomId });
}

export function sendMatchSignal(
  roomId: string,
  input: {
    to: string;
    type: WebcamSignalKind;
    sdp?: string;
    candidate?: RTCIceCandidateInit | null;
  }
): void {
  getSocket().emit("match:signal", {
    roomId,
    to: input.to,
    type: input.type,
    sdp: input.sdp,
    candidate: input.candidate ?? null,
  });
}

export function sendMatchFrame(roomId: string, frame: ArrayBuffer) {
  getSocket().emit("match:frame", { roomId, frame });
}

export function sendMatchAudio(roomId: string, pcm: ArrayBuffer) {
  getSocket().emit("match:audio", { roomId, pcm });
}

export function subscribeToMatchFrames(
  roomId: string,
  cb: (frame: Uint8Array) => void
): () => void {
  const socket = getSocket();
  const onFrame = (payload: { roomId?: string; frame?: ArrayBuffer | Uint8Array }) => {
    if (!payload || payload.roomId !== roomId || !payload.frame) return;
    const frame = payload.frame;
    const bytes =
      frame instanceof ArrayBuffer
        ? new Uint8Array(frame)
        : new Uint8Array(frame.buffer, frame.byteOffset, frame.byteLength);
    cb(bytes);
  };
  socket.on("match:frame", onFrame);
  return () => {
    socket.off("match:frame", onFrame);
  };
}

export function subscribeToMatchAudio(
  roomId: string,
  cb: (pcm: Uint8Array) => void
): () => void {
  const socket = getSocket();
  const onAudio = (payload: { roomId?: string; pcm?: ArrayBuffer | Uint8Array }) => {
    if (!payload || payload.roomId !== roomId || !payload.pcm) return;
    const pcm = payload.pcm;
    const bytes =
      pcm instanceof ArrayBuffer
        ? new Uint8Array(pcm)
        : new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
    cb(bytes);
  };
  socket.on("match:audio", onAudio);
  return () => {
    socket.off("match:audio", onAudio);
  };
}
