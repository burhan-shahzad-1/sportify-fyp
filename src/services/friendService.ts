import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import type { Friendship, FriendshipStatus } from "../types";

const friendshipsCol = collection(db, "friendships");

function toFriendship(id: string, data: Record<string, unknown>): Friendship {
  return {
    friendshipId: id,
    user1Id: (data.user1Id as string) ?? "",
    user2Id: (data.user2Id as string) ?? "",
    status: (data.status as FriendshipStatus) ?? "pending",
    createdAt: (data.createdAt as Friendship["createdAt"]) ?? null,
  };
}

/** All friendships involving this user (as sender or recipient), live. */
export function subscribeToFriendships(
  uid: string,
  cb: (friendships: Friendship[]) => void
): () => void {
  const q1 = query(friendshipsCol, where("user1Id", "==", uid));
  const q2 = query(friendshipsCol, where("user2Id", "==", uid));
  const state: { sent: Friendship[]; received: Friendship[] } = {
    sent: [],
    received: [],
  };
  const emit = () => cb([...state.sent, ...state.received]);
  const unsub1 = onSnapshot(q1, (snap) => {
    state.sent = snap.docs.map((d) => toFriendship(d.id, d.data()));
    emit();
  });
  const unsub2 = onSnapshot(q2, (snap) => {
    state.received = snap.docs.map((d) => toFriendship(d.id, d.data()));
    emit();
  });
  return () => {
    unsub1();
    unsub2();
  };
}

export async function sendFriendRequest(
  fromUid: string,
  toUid: string
): Promise<void> {
  // Prevent duplicates in either direction
  const existing = await getFriendshipBetween(fromUid, toUid);
  if (existing) return;
  const ref = doc(friendshipsCol);
  await setDoc(ref, {
    friendshipId: ref.id,
    user1Id: fromUid,
    user2Id: toUid,
    status: "pending",
    createdAt: serverTimestamp(),
  });
}

export async function getFriendshipBetween(
  a: string,
  b: string
): Promise<Friendship | null> {
  const s1 = await getDocs(
    query(friendshipsCol, where("user1Id", "==", a), where("user2Id", "==", b))
  );
  if (!s1.empty) return toFriendship(s1.docs[0].id, s1.docs[0].data());
  const s2 = await getDocs(
    query(friendshipsCol, where("user1Id", "==", b), where("user2Id", "==", a))
  );
  if (!s2.empty) return toFriendship(s2.docs[0].id, s2.docs[0].data());
  return null;
}

export async function acceptFriendRequest(friendshipId: string): Promise<void> {
  await updateDoc(doc(friendshipsCol, friendshipId), { status: "accepted" });
}

export async function declineFriendRequest(friendshipId: string): Promise<void> {
  await deleteDoc(doc(friendshipsCol, friendshipId));
}

export async function removeFriend(friendshipId: string): Promise<void> {
  await deleteDoc(doc(friendshipsCol, friendshipId));
}
