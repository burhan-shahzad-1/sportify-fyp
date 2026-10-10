import { Router } from "express";
import { authRequired, loadUser } from "../middleware/auth.js";
import { Video, toVideo } from "../models/Video.js";
import { Room, toRoom } from "../models/Room.js";
import { listRooms } from "./rooms.js";
import { upsertOfficialEmbed } from "../ensureLibrary.js";

function adminOnly(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ error: "Admins only" });
  }
  next();
}

function youtubeIdFromUrl(value) {
  const raw = String(value || "").trim();
  const match = raw.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|live\/)|youtu\.be\/)([\w-]{11})/
  );
  if (match) return match[1];
  if (/^[\w-]{11}$/.test(raw)) return raw;
  return null;
}

export function createAdminRouter(io) {
  const router = Router();

  router.get("/library", authRequired, loadUser, adminOnly, async (_req, res, next) => {
    try {
      const videos = await Video.find({ category: { $in: ["Football", "Cricket"] } }).sort({
        category: 1,
        title: 1,
      });
      const contentIds = videos.map((video) => video.contentId);
      const rooms = await Room.find({ contentId: { $in: contentIds }, streamMode: "youtube" });
      const roomByContent = new Map(rooms.map((room) => [room.contentId, room]));
      res.json(
        videos.map((video) => ({
          video: toVideo(video),
          room: toRoom(roomByContent.get(video.contentId)),
        }))
      );
    } catch (e) {
      next(e);
    }
  });

  router.post("/embeds", authRequired, loadUser, adminOnly, async (req, res, next) => {
    try {
      const youtubeId = youtubeIdFromUrl(req.body?.url);
      const category = req.body?.category === "Cricket" ? "Cricket" : "Football";
      const title = String(req.body?.title || "").trim();
      if (!youtubeId) {
        return res.status(400).json({ error: "Paste a YouTube link." });
      }
      if (!title) {
        return res.status(400).json({ error: "Title is required." });
      }
      const item = {
        contentId: `yt-${youtubeId}`,
        title,
        description: `Official-style YouTube embed for ${category}. Playback stays on YouTube.`,
        category,
        youtubeId,
        teams: [],
      };
      const room = await upsertOfficialEmbed(item, req.user.uid);
      const video = await Video.findOne({ contentId: item.contentId });
      io.emit("rooms:update", await listRooms());
      res.status(201).json({ video: toVideo(video), room: toRoom(room) });
    } catch (e) {
      next(e);
    }
  });

  return router;
}
