import mongoose from "mongoose";

const roomSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: "" },
    roomType: {
      type: String,
      enum: ["public", "private", "rival"],
      default: "public",
    },
    contentId: { type: String, default: "" },
    streamMode: {
      type: String,
      enum: ["none", "youtube", "live"],
      default: "none",
    },
    liveStreamKey: { type: String, default: "" },
    livePlaybackUrl: { type: String, default: "" },
    participants: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
    hostId: { type: String, required: true, index: true },
    privacySettings: { type: mongoose.Schema.Types.Mixed, default: {} },
    roomCode: { type: String, default: "" },
    team1Name: { type: String, default: "" },
    team2Name: { type: String, default: "" },
    competitiveFeatures: { type: mongoose.Schema.Types.Mixed, default: {} },
    averageRating: { type: Number, default: 0 },
    totalRatings: { type: Number, default: 0 },
  },
  { versionKey: false }
);

/** Room as sent to one user: the access code is only included for the host. */
export function toRoomFor(doc, uid) {
  const room = toRoom(doc);
  if (!room) return room;
  const d = typeof doc.toObject === "function" ? doc.toObject() : doc;
  if (uid && uid === d.hostId) room.roomCode = (d.roomCode ?? "").toUpperCase();
  return room;
}

export function normalizeCode(code) {
  return String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function toRoom(doc) {
  if (!doc) return null;
  const d = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return {
    roomId: d.roomId,
    name: d.name ?? "",
    description: d.description ?? "",
    roomType: d.roomType ?? "public",
    contentId: d.contentId ?? "",
    streamMode: d.streamMode || (d.contentId ? "youtube" : "none"),
    livePlaybackUrl: d.streamMode === "live" ? d.livePlaybackUrl ?? "" : "",
    participants: d.participants ?? [],
    createdAt: d.createdAt ?? null,
    hostId: d.hostId ?? "",
    privacySettings: d.privacySettings ?? {},
    // The access code is never sent to everyone; see toRoomFor().
    roomCode: "",
    team1Name: d.team1Name ?? "",
    team2Name: d.team2Name ?? "",
    competitiveFeatures: d.competitiveFeatures ?? {},
    averageRating: d.averageRating ?? 0,
    totalRatings: d.totalRatings ?? 0,
  };
}

export const Room = mongoose.model("Room", roomSchema);
