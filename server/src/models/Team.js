import mongoose from "mongoose";

const teamSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, default: "" },
    logoUrl: { type: String, default: "" },
    sport: { type: String, default: "" },
    country: { type: String, default: "" },
    league: { type: String, default: "" },
    description: { type: String, default: "" },
  },
  { versionKey: false }
);

export function toTeam(doc) {
  const d = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return {
    id: d.id,
    name: d.name ?? "",
    logoUrl: d.logoUrl ?? "",
    sport: d.sport ?? "",
    country: d.country ?? "",
    league: d.league ?? "",
    description: d.description ?? "",
  };
}

export const Team = mongoose.model("Team", teamSchema);
