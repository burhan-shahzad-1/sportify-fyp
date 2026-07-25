import mongoose from "mongoose";

const videoSchema = new mongoose.Schema(
  {
    contentId: { type: String, required: true, unique: true, index: true },
    title: { type: String, default: "" },
    description: { type: String, default: "" },
    duration: { type: Number, default: 0 },
    uploadDate: { type: Date, default: null },
    uploaderId: { type: String, default: "" },
    category: { type: String, default: "" },
    language: { type: String, default: "" },
    tags: { type: [String], default: [] },
    teams: { type: [String], default: [] },
    thumbnailUrl: { type: mongoose.Schema.Types.Mixed, default: "" },
    averageRating: { type: Number, default: 0 },
    videoUrls: { type: mongoose.Schema.Types.Mixed, default: "" },
    detailViews: { type: Number, default: 0 },
    isFeatured: { type: Boolean, default: false },
  },
  { versionKey: false }
);

export function toVideo(doc) {
  const d = typeof doc.toObject === "function" ? doc.toObject() : doc;
  const thumb = d.thumbnailUrl;
  return {
    contentId: d.contentId,
    title: d.title ?? "",
    description: d.description ?? "",
    duration: d.duration ?? 0,
    uploadDate: d.uploadDate ?? null,
    uploaderId: d.uploaderId ?? "",
    category: d.category ?? "",
    language: d.language ?? "",
    tags: d.tags ?? [],
    teams: d.teams ?? [],
    thumbnailUrl:
      typeof thumb === "string" ? thumb : thumb?.youtube ?? "",
    averageRating: d.averageRating ?? 0,
    videoUrls: d.videoUrls ?? "",
    detailViews: d.detailViews ?? 0,
    isFeatured: d.isFeatured ?? false,
  };
}

export const Video = mongoose.model("Video", videoSchema);
