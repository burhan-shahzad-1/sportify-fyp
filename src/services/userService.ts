import { api } from "../lib/api";
import type { UserProfile } from "../types";

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    return await api<UserProfile>(`/api/users/${uid}`);
  } catch (e) {
    if ((e as { status?: number }).status === 404) return null;
    throw e;
  }
}

export async function getUserProfiles(uids: string[]): Promise<UserProfile[]> {
  if (uids.length === 0) return [];
  const unique = [...new Set(uids)];
  return api<UserProfile[]>(`/api/users/batch?uids=${encodeURIComponent(unique.join(","))}`);
}

export async function updateUserProfile(
  uid: string,
  data: Partial<Pick<UserProfile, "displayName" | "bio" | "favoriteTeams" | "profilePicUrl">>
): Promise<void> {
  await api(`/api/users/${uid}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function searchUsers(term: string, excludeUid: string): Promise<UserProfile[]> {
  const q = term.trim();
  if (!q) return [];
  return api<UserProfile[]>(
    `/api/users/search?q=${encodeURIComponent(q)}&excludeUid=${encodeURIComponent(excludeUid)}`
  );
}
