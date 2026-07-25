import mongoose from "mongoose";

const sportSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, default: "" },
    logoUrl: { type: String, default: "" },
    description: { type: String, default: "" },
  },
  { versionKey: false }
);

export function toSport(doc) {
  const d = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return {
    id: d.id,
    name: d.name ?? "",
    logoUrl: d.logoUrl ?? "",
    description: d.description ?? "",
  };
}

export const Sport = mongoose.model("Sport", sportSchema);
