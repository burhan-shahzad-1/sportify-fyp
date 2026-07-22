import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  documentId,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { db } from "../lib/firebase";
import type { UserProfile } from "../types";

const usersCol = collection(db, "users");

function toProfile(id: string, data: Record<string, unknown>): UserProfile {
  return {
    uid: id,
    email: (data.email as string) ?? "",
    displayName: (data.displayName as string) ?? "",
    createdAt: (data.createdAt as UserProfile["createdAt"]) ?? null,
    role: (data.role as UserProfile["role"]) ?? "user",
    bio: (data.bio as string) ?? "",
    profilePicUrl: (data.profilePicUrl as string) ?? "",
    favoriteTeams: (data.favoriteTeams as string[]) ?? [],
  };
}

/** Create the users/{uid} doc if it doesn't exist (mirrors AuthWrapper in Flutter). */
export async function ensureUserDoc(user: User): Promise<void> {
  const ref = doc(usersCol, user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      uid: user.uid,
      email: user.email ?? "",
      displayName: user.displayName ?? user.email?.split("@")[0] ?? "Player",
      createdAt: serverTimestamp(),
      role: "user",
      bio: "",
      profilePicUrl: user.photoURL ?? "",
      favoriteTeams: [],
    });
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(usersCol, uid));
  return snap.exists() ? toProfile(snap.id, snap.data()) : null;
}

export async function getUserProfiles(uids: string[]): Promise<UserProfile[]> {
  if (uids.length === 0) return [];
  const results: UserProfile[] = [];
  // Firestore 'in' queries max 30 ids per batch
  for (let i = 0; i < uids.length; i += 30) {
    const batch = uids.slice(i, i + 30);
    const snap = await getDocs(query(usersCol, where(documentId(), "in", batch)));
    snap.forEach((d) => results.push(toProfile(d.id, d.data())));
  }
  return results;
}

export async function updateUserProfile(
  uid: string,
  data: Partial<Pick<UserProfile, "displayName" | "bio" | "favoriteTeams" | "profilePicUrl">>
): Promise<void> {
  await updateDoc(doc(usersCol, uid), data);
}

/** Case-insensitive client-side search by displayName or email. */
export async function searchUsers(term: string, excludeUid: string): Promise<UserProfile[]> {
  const snap = await getDocs(usersCol);
  const q = term.trim().toLowerCase();
  if (!q) return [];
  const out: UserProfile[] = [];
  snap.forEach((d) => {
    const p = toProfile(d.id, d.data());
    if (p.uid === excludeUid) return;
    if (
      p.displayName.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q)
    ) {
      out.push(p);
    }
  });
  return out;
}
