import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { MAX_LIVE_CAMERAS } from "../lib/webrtc";
import type { LiveMember, WebcamSignal, WebcamSignalKind } from "../types";

function membersCol(roomId: string) {
  return collection(db, "rooms", roomId, "liveMembers");
}

function signalsCol(roomId: string) {
  return collection(db, "rooms", roomId, "webcamSignals");
}

function toMember(id: string, data: Record<string, unknown>): LiveMember {
  return {
    uid: id,
    displayName: (data.displayName as string) ?? "Player",
    cameraOn: Boolean(data.cameraOn),
    seenAt: (data.seenAt as Timestamp | null) ?? null,
  };
}

export function subscribeToLiveMembers(
  roomId: string,
  cb: (members: LiveMember[]) => void
): () => void {
  return onSnapshot(membersCol(roomId), (snap) => {
    cb(snap.docs.map((d) => toMember(d.id, d.data())));
  });
}

export async function upsertLiveMember(
  roomId: string,
  uid: string,
  displayName: string,
  cameraOn: boolean
): Promise<void> {
  await setDoc(
    doc(membersCol(roomId), uid),
    {
      displayName,
      cameraOn,
      seenAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function touchLiveMember(
  roomId: string,
  uid: string,
  extra: Record<string, unknown> = {}
): Promise<void> {
  await setDoc(
    doc(membersCol(roomId), uid),
    { seenAt: serverTimestamp(), ...extra },
    { merge: true }
  );
}

export class CameraLimitError extends Error {
  constructor() {
    super(`This room already has ${MAX_LIVE_CAMERAS} live cameras`);
    this.name = "CameraLimitError";
  }
}

/** Throws CameraLimitError if 4 other people already have cameras on. */
export async function assertCameraSlot(
  roomId: string,
  uid: string
): Promise<void> {
  const snap = await getDocs(membersCol(roomId));
  const othersOn = snap.docs.filter(
    (d) => d.id !== uid && Boolean(d.data().cameraOn)
  ).length;
  if (othersOn >= MAX_LIVE_CAMERAS) {
    throw new CameraLimitError();
  }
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
  await addDoc(signalsCol(roomId), {
    from: input.from,
    to: input.to,
    type: input.type,
    sdp: input.sdp ?? null,
    candidate: input.candidate ?? null,
    createdAt: serverTimestamp(),
  });
}

export function subscribeToWebcamSignals(
  roomId: string,
  uid: string,
  onAdded: (signal: WebcamSignal) => void
): () => void {
  const q = query(signalsCol(roomId), where("to", "==", uid));
  return onSnapshot(q, (snap) => {
    for (const change of snap.docChanges()) {
      if (change.type !== "added") continue;
      const data = change.doc.data();
      onAdded({
        id: change.doc.id,
        from: (data.from as string) ?? "",
        to: (data.to as string) ?? "",
        type: (data.type as WebcamSignalKind) ?? "ice",
        sdp: (data.sdp as string | undefined) ?? undefined,
        candidate: (data.candidate as RTCIceCandidateInit | null) ?? null,
      });
    }
  });
}

export async function deleteWebcamSignal(
  roomId: string,
  signalId: string
): Promise<void> {
  await deleteDoc(doc(signalsCol(roomId), signalId));
}

async function deleteQueryDocs(
  roomId: string,
  field: "from" | "to",
  uid: string
): Promise<void> {
  const snap = await getDocs(query(signalsCol(roomId), where(field, "==", uid)));
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
}

export async function leaveLiveMember(
  roomId: string,
  uid: string
): Promise<void> {
  await Promise.all([
    deleteDoc(doc(membersCol(roomId), uid)).catch(() => {}),
    deleteQueryDocs(roomId, "from", uid).catch(() => {}),
    deleteQueryDocs(roomId, "to", uid).catch(() => {}),
  ]);
}

export async function deleteRoomWebcamData(roomId: string): Promise<void> {
  const [members, signals] = await Promise.all([
    getDocs(membersCol(roomId)),
    getDocs(signalsCol(roomId)),
  ]);
  await Promise.all([
    ...members.docs.map((d) => deleteDoc(d.ref)),
    ...signals.docs.map((d) => deleteDoc(d.ref)),
  ]);
}
