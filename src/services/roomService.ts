import { api } from "../lib/api";
import { getSocket } from "../lib/socket";
import type { Message, Room, RoomType, StreamMode } from "../types";

export function subscribeToRooms(cb: (rooms: Room[]) => void): () => void {
  const socket = getSocket();
  const onUpdate = (rooms: Room[]) => cb(rooms);
  socket.on("rooms:update", onUpdate);
  socket.emit("rooms:subscribe");
  // Also fetch once via REST in case socket event is delayed
  api<Room[]>("/api/rooms")
    .then(cb)
    .catch(console.error);
  return () => {
    socket.off("rooms:update", onUpdate);
  };
}

export function subscribeToRoom(
  roomId: string,
  cb: (room: Room | null) => void
): () => void {
  const socket = getSocket();
  const onUpdate = (room: Room | null) => {
    if (room && room.roomId !== roomId) return;
    if (!room) {
      cb(null);
      return;
    }
    cb(room);
  };
  socket.on("room:update", onUpdate);
  socket.emit("room:subscribe", roomId);
  api<Room>(`/api/rooms/${roomId}`)
    .then(cb)
    .catch(() => cb(null));
  return () => {
    socket.off("room:update", onUpdate);
    socket.emit("room:unsubscribe", roomId);
  };
}

export async function getRoom(roomId: string): Promise<Room | null> {
  try {
    return await api<Room>(`/api/rooms/${roomId}`);
  } catch (e) {
    if ((e as { status?: number }).status === 404) return null;
    throw e;
  }
}

export interface CreateRoomInput {
  name: string;
  description: string;
  roomType: RoomType;
  contentId: string;
  streamMode?: StreamMode;
  hostId: string;
  team1Name: string;
  team2Name: string;
}

export async function createRoom(input: CreateRoomInput): Promise<string> {
  const res = await api<{ roomId: string }>("/api/rooms", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return res.roomId;
}

export async function updateRoom(
  roomId: string,
  data: Partial<
    Pick<Room, "name" | "description" | "roomType" | "contentId" | "streamMode">
  >
): Promise<void> {
  await api(`/api/rooms/${roomId}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export interface RoomIngest {
  rtmpUrl: string;
  streamKey: string;
  playbackUrl: string;
}

export async function getRoomIngest(roomId: string): Promise<RoomIngest> {
  return api<RoomIngest>(`/api/rooms/${roomId}/ingest`);
}

export async function joinRoom(roomId: string, userId: string, code?: string): Promise<void> {
  await api(`/api/rooms/${roomId}/join`, {
    method: "POST",
    body: JSON.stringify({ userId, code }),
  });
}

/** Join a private room from its 6-character code alone. Returns the room. */
export async function joinRoomByCode(code: string): Promise<Room> {
  return api<Room>("/api/rooms/join-by-code", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

export async function leaveRoom(roomId: string): Promise<void> {
  await api(`/api/rooms/${roomId}/leave`, { method: "POST" });
}

export async function deleteRoom(roomId: string): Promise<void> {
  await api(`/api/rooms/${roomId}`, { method: "DELETE" });
}

export function subscribeToMessages(
  roomId: string,
  cb: (messages: Message[]) => void
): () => void {
  const socket = getSocket();
  let messages: Message[] = [];

  const emit = () => cb([...messages]);

  const onFull = (payload: { roomId: string; messages: Message[] } | Message[]) => {
    // Support both { roomId, messages } and legacy array shape
    if (Array.isArray(payload)) {
      if (payload.length > 0 && payload[0].roomId !== roomId) return;
      messages = payload;
    } else {
      if (payload.roomId !== roomId) return;
      messages = payload.messages;
    }
    emit();
  };
  const onNew = (msg: Message) => {
    if (msg.roomId !== roomId) return;
    if (messages.some((m) => m.messageId === msg.messageId)) return;
    messages = [...messages, msg];
    emit();
  };

  socket.on("messages:update", onFull);
  socket.on("message:new", onNew);
  socket.emit("room:subscribe", roomId);

  api<Message[]>(`/api/rooms/${roomId}/messages`)
    .then(onFull)
    .catch(console.error);

  return () => {
    socket.off("messages:update", onFull);
    socket.off("message:new", onNew);
  };
}

export async function sendMessage(
  roomId: string,
  senderId: string,
  senderName: string,
  content: string,
  messageType: Message["messageType"] = "chat"
): Promise<void> {
  await api(`/api/rooms/${roomId}/messages`, {
    method: "POST",
    body: JSON.stringify({ senderId, senderName, content, messageType }),
  });
}

export async function rateRoom(
  roomId: string,
  userId: string,
  stars: number
): Promise<void> {
  await api(`/api/rooms/${roomId}/ratings`, {
    method: "POST",
    body: JSON.stringify({ userId, stars }),
  });
}

export async function getUserRating(
  roomId: string,
  userId: string
): Promise<number> {
  const res = await api<{ stars: number }>(`/api/rooms/${roomId}/ratings/${userId}`);
  return res.stars ?? 0;
}
