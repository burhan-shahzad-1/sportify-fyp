import { getSocket } from "../lib/socket";
import { MAX_LIVE_CAMERAS } from "../lib/webrtc";
import type { LiveMember, WebcamSignal, WebcamSignalKind } from "../types";

export class CameraLimitError extends Error {
  constructor() {
    super(`This room already has ${MAX_LIVE_CAMERAS} live cameras`);
    this.name = "CameraLimitError";
  }
}

type Ack = { ok?: boolean; error?: string; members?: LiveMember[] };

function emitAck(event: string, payload: unknown): Promise<Ack> {
  return new Promise((resolve, reject) => {
    getSocket()
      .timeout(5000)
      .emit(event, payload, (err: Error | null, res: Ack = {}) => {
        if (err) {
          reject(err);
          return;
        }
        if (res.error === "limit") {
          reject(new CameraLimitError());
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

export function subscribeToLiveMembers(
  roomId: string,
  cb: (members: LiveMember[]) => void
): () => void {
  const socket = getSocket();
  const onMembers = (payload: { roomId: string; members: LiveMember[] }) => {
    if (payload.roomId !== roomId) return;
    cb(payload.members ?? []);
  };
  socket.on("webcam:members", onMembers);
  return () => {
    socket.off("webcam:members", onMembers);
  };
}

export async function upsertLiveMember(
  roomId: string,
  displayName: string,
  cameraOn: boolean
): Promise<void> {
  if (cameraOn) {
    await emitAck("webcam:set-camera", { roomId, displayName, cameraOn: true });
    return;
  }
  await emitAck("webcam:join", { roomId, displayName, cameraOn: false });
}

export async function touchLiveMember(
  roomId: string,
  extra: Record<string, unknown> = {}
): Promise<void> {
  getSocket().emit("webcam:touch", { roomId, ...extra });
}

export async function assertCameraSlot(roomId: string): Promise<void> {
  await emitAck("webcam:assert-slot", { roomId });
}

export async function sendWebcamSignal(
  roomId: string,
  input: {
    from: string;
    to: string;
    type: WebcamSignalKind;
    sdp?: string;
    candidate?: RTCIceCandidateInit | null;
  }
): Promise<void> {
  getSocket().emit("webcam:signal", {
    roomId,
    to: input.to,
    type: input.type,
    sdp: input.sdp,
    candidate: input.candidate ?? null,
  });
}

export function subscribeToWebcamSignals(
  roomId: string,
  uid: string,
  onAdded: (signal: WebcamSignal) => void
): () => void {
  const socket = getSocket();
  const onSignal = (signal: WebcamSignal & { roomId?: string }) => {
    if (signal.roomId && signal.roomId !== roomId) return;
    if (signal.to !== uid) return;
    onAdded(signal);
  };
  socket.on("webcam:signal", onSignal);
  return () => {
    socket.off("webcam:signal", onSignal);
  };
}

export async function leaveLiveMember(roomId: string): Promise<void> {
  getSocket().emit("webcam:leave", { roomId });
}
