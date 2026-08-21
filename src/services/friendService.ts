import { api } from "../lib/api";
import { getSocket } from "../lib/socket";
import type { Friendship } from "../types";

export function subscribeToFriendships(
  uid: string,
  cb: (friendships: Friendship[]) => void
): () => void {
  const socket = getSocket();
  const onUpdate = (list: Friendship[]) => cb(list);
  socket.on("friends:update", onUpdate);
  socket.emit("friends:subscribe");
  api<Friendship[]>("/api/friends")
    .then(cb)
    .catch(console.error);
  void uid;
  return () => {
    socket.off("friends:update", onUpdate);
  };
}

export async function sendFriendRequest(
  fromUid: string,
  toUid: string
): Promise<void> {
  await api("/api/friends/request", {
    method: "POST",
    body: JSON.stringify({ fromUid, toUid }),
  });
}

export async function getFriendshipBetween(
  a: string,
  b: string
): Promise<Friendship | null> {
  return api<Friendship | null>(
    `/api/friends/between?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`
  );
}

export async function acceptFriendRequest(friendshipId: string): Promise<void> {
  await api(`/api/friends/${friendshipId}/accept`, { method: "POST" });
}

export async function declineFriendRequest(friendshipId: string): Promise<void> {
  await api(`/api/friends/${friendshipId}`, { method: "DELETE" });
}

export async function removeFriend(friendshipId: string): Promise<void> {
  await api(`/api/friends/${friendshipId}`, { method: "DELETE" });
}
