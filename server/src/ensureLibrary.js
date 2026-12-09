import { v4 as uuidv4 } from "uuid";
import { User } from "./models/User.js";
import { Video } from "./models/Video.js";
import { Room } from "./models/Room.js";
import { hashPassword } from "./utils/passwords.js";
import { applyStreamFields } from "./utils/liveStream.js";

/** Official channel uploads. Playback stays on YouTube’s embed player. */
export const OFFICIAL_EMBEDS = [
  {
    contentId: "fifa-fra-aus-2018",
    title: "France v Australia — 2018 FIFA World Cup highlights",
    description: "Official FIFA match highlights, played in YouTube’s embed player.",
    category: "Football",
    youtubeId: "-4_SXeQdIJo",
    teams: ["France", "Australia"],
  },
  {
    contentId: "icc-ind-pak-t20-2026",
    title: "India v Pakistan — ICC Men’s T20 World Cup highlights",
    description: "Official ICC match highlights, played in YouTube’s embed player.",
    category: "Cricket",
    youtubeId: "l7IikJ4nUoc",
    teams: ["India", "Pakistan"],
  },
];

export const ADMIN_EMAIL = "admin@sportify.app";

function youtubeWatchUrl(youtubeId) {
  return `https://www.youtube.com/watch?v=${youtubeId}`;
}

export async function ensureAdminUser() {
  let admin = await User.findOne({ email: ADMIN_EMAIL });
  if (!admin) {
    admin = await User.create({
      uid: uuidv4(),
      email: ADMIN_EMAIL,
      displayName: "Sportify Admin",
      role: "admin",
      bio: "Publishes official match embeds.",
      profilePicUrl: "",
      favoriteTeams: [],
      passwordHash: await hashPassword("SportifyAdmin1"),
      createdAt: new Date(),
    });
    console.log(`Admin account created for ${ADMIN_EMAIL}`);
  } else if (admin.role !== "admin") {
    admin.role = "admin";
    await admin.save();
  }
  return admin;
}

export async function upsertOfficialEmbed(item, adminUid) {
  await Video.findOneAndUpdate(
    { contentId: item.contentId },
    {
      contentId: item.contentId,
      title: item.title,
      description: item.description,
      duration: 0,
      uploadDate: new Date(),
      uploaderId: adminUid,
      category: item.category,
      language: "en",
      tags: [item.category.toLowerCase(), "highlights", "official"],
      teams: item.teams,
      thumbnailUrl: `https://img.youtube.com/vi/${item.youtubeId}/hqdefault.jpg`,
      averageRating: 0,
      videoUrls: { youtube: youtubeWatchUrl(item.youtubeId) },
      detailViews: 0,
      isFeatured: true,
    },
    { upsert: true, new: true }
  );

  let room = await Room.findOne({ contentId: item.contentId, streamMode: "youtube" });
  if (!room) {
    room = new Room({
      roomId: uuidv4(),
      name: item.title,
      description: item.description,
      roomType: "public",
      contentId: item.contentId,
      participants: [adminUid],
      createdAt: new Date(),
      hostId: adminUid,
      privacySettings: {},
      roomCode: "",
      team1Name: item.teams[0] || "",
      team2Name: item.teams[1] || "",
      competitiveFeatures: {},
      averageRating: 0,
      totalRatings: 0,
    });
    applyStreamFields(room, { streamMode: "youtube", contentId: item.contentId });
    await room.save();
  }
  return room;
}

export async function ensureOfficialLibrary() {
  const admin = await ensureAdminUser();
  for (const item of OFFICIAL_EMBEDS) {
    await upsertOfficialEmbed(item, admin.uid);
  }
  return admin;
}
