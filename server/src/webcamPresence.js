const MAX_LIVE_CAMERAS = 4;
const STALE_MS = 60_000;

/** @type {Map<string, Map<string, { uid: string, displayName: string, cameraOn: boolean, seenAt: number }>>} */
const membersByRoom = new Map();

function membersOf(roomId) {
  if (!membersByRoom.has(roomId)) membersByRoom.set(roomId, new Map());
  return membersByRoom.get(roomId);
}

function prune(roomId) {
  const members = membersOf(roomId);
  const now = Date.now();
  for (const [uid, member] of members) {
    if (now - member.seenAt > STALE_MS) members.delete(uid);
  }
  if (members.size === 0) membersByRoom.delete(roomId);
}

export function listMembers(roomId) {
  prune(roomId);
  return [...(membersByRoom.get(roomId)?.values() ?? [])];
}

export function upsertMember(roomId, uid, { displayName, cameraOn }) {
  const members = membersOf(roomId);
  const prev = members.get(uid);
  members.set(uid, {
    uid,
    displayName: displayName || prev?.displayName || "Player",
    cameraOn: cameraOn ?? prev?.cameraOn ?? false,
    seenAt: Date.now(),
  });
  return listMembers(roomId);
}

export function removeMember(roomId, uid) {
  membersOf(roomId).delete(uid);
  return listMembers(roomId);
}

export function clearRoom(roomId) {
  membersByRoom.delete(roomId);
}

export function othersWithCamera(roomId, uid) {
  return listMembers(roomId).filter((m) => m.cameraOn && m.uid !== uid).length;
}

export { MAX_LIVE_CAMERAS };
