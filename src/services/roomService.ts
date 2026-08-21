import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import type { Message, Room, RoomType } from "../types";
import { deleteRoomWebcamData } from "./webcamService";

const roomsCol = collection(db, "rooms");

function toRoom(id: string, data: Record<string, unknown>): Room {
  return {
    roomId: id,
    name: (data.name as string) ?? "",
    description: (data.description as string) ?? "",
    roomType: (data.roomType as RoomType) ?? "public",
    contentId: (data.contentId as string) ?? "",
    participants: (data.participants as string[]) ?? [],
    createdAt: (data.createdAt as Room["createdAt"]) ?? null,
    hostId: (data.hostId as string) ?? "",
    privacySettings: (data.privacySettings as Record<string, unknown>) ?? {},
    roomCode: (data.roomCode as string) ?? "",
    team1Name: (data.team1Name as string) ?? "",
    team2Name: (data.team2Name as string) ?? "",
    competitiveFeatures: (data.competitiveFeatures as Record<string, unknown>) ?? {},
    averageRating: (data.averageRating as number) ?? 0,
    totalRatings: (data.totalRatings as number) ?? 0,
  };
}

function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function subscribeToRooms(cb: (rooms: Room[]) => void): () => void {
  const q = query(roomsCol, orderBy("createdAt", "desc"));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => toRoom(d.id, d.data())));
  });
}

export function subscribeToRoom(
  roomId: string,
  cb: (room: Room | null) => void
): () => void {
  return onSnapshot(doc(roomsCol, roomId), (snap) => {
    cb(snap.exists() ? toRoom(snap.id, snap.data()!) : null);
  });
}

export async function getRoom(roomId: string): Promise<Room | null> {
  const snap = await getDoc(doc(roomsCol, roomId));
  return snap.exists() ? toRoom(snap.id, snap.data()) : null;
}

export interface CreateRoomInput {
  name: string;
  description: string;
  roomType: RoomType;
  contentId: string;
  hostId: string;
  team1Name: string;
  team2Name: string;
}

export async function createRoom(input: CreateRoomInput): Promise<string> {
  const ref = doc(roomsCol);
  const roomCode = input.roomType === "private" ? generateRoomCode() : "";
  await setDoc(ref, {
    roomId: ref.id,
    name: input.name,
    description: input.description,
    roomType: input.roomType,
    contentId: input.contentId,
    participants: [input.hostId],
    createdAt: serverTimestamp(),
    hostId: input.hostId,
    privacySettings: {},
    roomCode,
    team1Name: input.team1Name,
    team2Name: input.team2Name,
    competitiveFeatures: {},
    averageRating: 0,
    totalRatings: 0,
  });
  return ref.id;
}

export async function updateRoom(
  roomId: string,
  data: Partial<Pick<Room, "name" | "description" | "roomType" | "contentId">>
): Promise<void> {
  await updateDoc(doc(roomsCol, roomId), data);
}

export async function joinRoom(roomId: string, userId: string): Promise<void> {
  await updateDoc(doc(roomsCol, roomId), { participants: arrayUnion(userId) });
}

export async function deleteRoom(roomId: string): Promise<void> {
  // Batch-delete messages first (mirrors Flutter behavior)
  const msgs = await getDocs(collection(db, "rooms", roomId, "messages"));
  const batch = writeBatch(db);
  msgs.forEach((m) => batch.delete(m.ref));
  batch.delete(doc(roomsCol, roomId));
  await batch.commit();
  await deleteRoomWebcamData(roomId).catch(() => {});
}

// ---------- Messages ----------

export function subscribeToMessages(
  roomId: string,
  cb: (messages: Message[]) => void
): () => void {
  const q = query(
    collection(db, "rooms", roomId, "messages"),
    orderBy("timestamp", "asc")
  );
  return onSnapshot(q, (snap) => {
    cb(
      snap.docs.map((d) => {
        const data = d.data();
        return {
          messageId: d.id,
          roomId,
          senderId: (data.senderId as string) ?? "",
          senderName: (data.senderName as string) ?? "",
          content: (data.content as string) ?? "",
          timestamp: data.timestamp ?? null,
          messageType: (data.messageType as Message["messageType"]) ?? "chat",
        };
      })
    );
  });
}

export async function sendMessage(
  roomId: string,
  senderId: string,
  senderName: string,
  content: string,
  messageType: Message["messageType"] = "chat"
): Promise<void> {
  await addDoc(collection(db, "rooms", roomId, "messages"), {
    roomId,
    senderId,
    senderName,
    content,
    timestamp: serverTimestamp(),
    messageType,
  });
}

// ---------- Ratings (public rooms only) ----------

export async function rateRoom(
  roomId: string,
  userId: string,
  stars: number
): Promise<void> {
  const ratingRef = doc(db, "rooms", roomId, "ratings", userId);
  const existing = await getDoc(ratingRef);
  await setDoc(ratingRef, {
    stars,
    userId,
    roomId,
    createdAt: existing.exists() ? existing.data()?.createdAt : serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  // Recompute aggregate
  const all = await getDocs(collection(db, "rooms", roomId, "ratings"));
  let total = 0;
  all.forEach((d) => (total += (d.data().stars as number) ?? 0));
  const count = all.size;
  await updateDoc(doc(roomsCol, roomId), {
    averageRating: count > 0 ? total / count : 0,
    totalRatings: count,
  });
}

export async function getUserRating(
  roomId: string,
  userId: string
): Promise<number> {
  const snap = await getDoc(doc(db, "rooms", roomId, "ratings", userId));
  return snap.exists() ? ((snap.data().stars as number) ?? 0) : 0;
}
