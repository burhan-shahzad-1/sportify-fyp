import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    uid: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    displayName: { type: String, default: "Player" },
    createdAt: { type: Date, default: Date.now },
    role: {
      type: String,
      enum: ["user", "contentManager", "admin"],
      default: "user",
    },
    bio: { type: String, default: "" },
    profilePicUrl: { type: String, default: "" },
    favoriteTeams: { type: [String], default: [] },
    passwordHash: { type: String, default: null },
    googleId: { type: String, default: null, sparse: true, index: true },
    // Migrated Firebase Auth scrypt fields
    firebaseHash: { type: String, default: null },
    firebaseSalt: { type: String, default: null },
  },
  { versionKey: false }
);

export const User = mongoose.model("User", userSchema);
