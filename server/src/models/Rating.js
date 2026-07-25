import mongoose from "mongoose";

const ratingSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, index: true },
    userId: { type: String, required: true },
    stars: { type: Number, required: true, min: 1, max: 5 },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

ratingSchema.index({ roomId: 1, userId: 1 }, { unique: true });

export const Rating = mongoose.model("Rating", ratingSchema);
