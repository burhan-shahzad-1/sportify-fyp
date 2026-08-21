import mongoose from "mongoose";

const friendshipSchema = new mongoose.Schema(
  {
    friendshipId: { type: String, required: true, unique: true, index: true },
    user1Id: { type: String, required: true, index: true },
    user2Id: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ["pending", "accepted", "declined", "blocked"],
      default: "pending",
    },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export function toFriendship(doc) {
  const d = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return {
    friendshipId: d.friendshipId,
    user1Id: d.user1Id ?? "",
    user2Id: d.user2Id ?? "",
    status: d.status ?? "pending",
    createdAt: d.createdAt ?? null,
  };
}

export const Friendship = mongoose.model("Friendship", friendshipSchema);
