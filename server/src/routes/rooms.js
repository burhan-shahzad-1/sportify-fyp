import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { Room, toRoom, toRoomFor, normalizeCode } from "../models/Room.js";
import { User } from "../models/User.js";
import { Message, toMessage } from "../models/Message.js";
import { Rating } from "../models/Rating.js";
import { authRequired } from "../middleware/auth.js";
import { generateRoomCode } from "../utils/roomCode.js";
import { applyStreamFields, ingestFor, resolveStreamMode } from "../utils/liveStream.js";
import { clearRoom as clearWebcamRoom } from "../webcamPresence.js";

export async function listRooms() {
  const rooms = await Room.find().sort({ createdAt: -1 });
  return rooms.map(toRoom);
}

export function createRoomsRouter(io) {
  const router = Router();

  router.get("/", authRequired, async (_req, res, next) => {
    try {
      res.json(await listRooms());
    } catch (e) {
      next(e);
    }
  });

  router.get("/:roomId", authRequired, async (req, res, next) => {
    try {
      const room = await Room.findOne({ roomId: req.params.roomId });
      if (!room) return res.status(404).json({ error: "Room not found" });
      res.json(toRoomFor(room, req.auth.uid));
    } catch (e) {
      next(e);
    }
  });

  router.post("/", authRequired, async (req, res, next) => {
    try {
      const {
        name,
        description = "",
        roomType = "public",
        contentId = "",
        streamMode,
        hostId,
        team1Name = "",
        team2Name = "",
      } = req.body || {};
      if (!name || !hostId) {
        return res.status(400).json({ error: "name and hostId are required" });
      }
      if (hostId !== req.auth.uid) {
        return res.status(403).json({ error: "hostId must match authenticated user" });
      }
      const actor = await User.findOne({ uid: req.auth.uid }).select("role");
      if (actor?.role === "admin" && streamMode === "live") {
        return res.status(403).json({
          error: "Admins publish embedded videos. Go live is for club accounts.",
        });
      }

      if (resolveStreamMode(streamMode, contentId) === "none") {
        return res.status(400).json({ error: "Choose a match feed: YouTube or Go live." });
      }

      const roomId = uuidv4();
      const room = new Room({
        roomId,
        name,
        description,
        roomType,
        contentId,
        participants: [hostId],
        createdAt: new Date(),
        hostId,
        privacySettings: {},
        roomCode: roomType === "private" ? generateRoomCode() : "",
        team1Name,
        team2Name,
        competitiveFeatures: {},
        averageRating: 0,
        totalRatings: 0,
      });
      applyStreamFields(room, { streamMode, contentId });
      await room.save();

      io.emit("rooms:update", await listRooms());
      res.status(201).json({ roomId: room.roomId, room: toRoomFor(room, req.auth.uid) });
    } catch (e) {
      next(e);
    }
  });

  router.get("/:roomId/ingest", authRequired, async (req, res, next) => {
    try {
      const room = await Room.findOne({ roomId: req.params.roomId });
      if (!room) return res.status(404).json({ error: "Room not found" });
      if (room.hostId !== req.auth.uid) {
        return res.status(403).json({ error: "Only the host can view ingest settings" });
      }
      const mode = room.streamMode || (room.contentId ? "youtube" : "none");
      if (mode !== "live") {
        return res.status(400).json({ error: "This room is not set to live streaming" });
      }
      applyStreamFields(room, { streamMode: "live" });
      if (room.isModified()) await room.save();
      res.json(ingestFor(room.liveStreamKey));
    } catch (e) {
      next(e);
    }
  });

  router.patch("/:roomId", authRequired, async (req, res, next) => {
    try {
      const room = await Room.findOne({ roomId: req.params.roomId });
      if (!room) return res.status(404).json({ error: "Room not found" });
      if (room.hostId !== req.auth.uid) {
        return res.status(403).json({ error: "Only the host can update this room" });
      }
      const allowed = ["name", "description", "roomType"];
      for (const key of allowed) {
        if (req.body?.[key] !== undefined) room[key] = req.body[key];
      }
      if (req.body?.streamMode !== undefined || req.body?.contentId !== undefined) {
        const nextMode =
          req.body.streamMode !== undefined
            ? req.body.streamMode
            : req.body.contentId
              ? "youtube"
              : room.streamMode || "none";
        applyStreamFields(room, {
          streamMode: nextMode,
          contentId: req.body.contentId,
        });
      }
      if (room.roomType === "private" && !room.roomCode) room.roomCode = generateRoomCode();
      await room.save();
      const payload = toRoom(room);
      io.emit("rooms:update", await listRooms());
      io.to(`room:${room.roomId}`).emit("room:update", payload);
      res.json(toRoomFor(room, req.auth.uid));
    } catch (e) {
      next(e);
    }
  });

  const addParticipant = async (room, uid) => {
    if (!room.participants.includes(uid)) {
      room.participants.push(uid);
      await room.save();
      io.emit("rooms:update", await listRooms());
      io.to(`room:${room.roomId}`).emit("room:update", toRoom(room));
    }
  };

  const isAdmin = async (uid) => (await User.findOne({ uid }, { role: 1 }))?.role === "admin";

  // Join a private room from just its code (lobby "Join with code").
  router.post("/join-by-code", authRequired, async (req, res, next) => {
    try {
      const code = normalizeCode(req.body?.code);
      if (code.length !== 6) {
        return res.status(400).json({ error: "Room codes are 6 letters or numbers." });
      }
      const room = await Room.findOne({
        roomType: "private",
        roomCode: { $regex: `^${code}$`, $options: "i" },
      });
      if (!room) {
        return res.status(404).json({ error: "No private room has that code. Check it with the host." });
      }
      await addParticipant(room, req.auth.uid);
      res.json(toRoomFor(room, req.auth.uid));
    } catch (e) {
      next(e);
    }
  });

  router.post("/:roomId/join", authRequired, async (req, res, next) => {
    try {
      const room = await Room.findOne({ roomId: req.params.roomId });
      if (!room) return res.status(404).json({ error: "Room not found" });
      const userId = req.body?.userId || req.auth.uid;
      if (userId !== req.auth.uid) {
        return res.status(403).json({ error: "Cannot join as another user" });
      }
      const needsCode =
        room.roomType === "private" &&
        room.hostId !== userId &&
        !room.participants.includes(userId) &&
        !(await isAdmin(userId));
      if (needsCode && normalizeCode(req.body?.code) !== normalizeCode(room.roomCode)) {
        return res.status(403).json({
          error: "Incorrect access code. Ask the host for the room code.",
          code: "bad_code",
        });
      }
      await addParticipant(room, userId);
      res.json(toRoomFor(room, userId));
    } catch (e) {
      next(e);
    }
  });

  router.post("/:roomId/leave", authRequired, async (req, res, next) => {
    try {
      const room = await Room.findOne({ roomId: req.params.roomId });
      if (!room) return res.status(404).json({ error: "Room not found" });
      const uid = req.auth.uid;
      if (uid !== room.hostId && room.participants.includes(uid)) {
        room.participants = room.participants.filter((p) => p !== uid);
        await room.save();
        io.emit("rooms:update", await listRooms());
        io.to(`room:${room.roomId}`).emit("room:update", toRoom(room));
      }
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  });

  router.delete("/:roomId", authRequired, async (req, res, next) => {
    try {
      const room = await Room.findOne({ roomId: req.params.roomId });
      if (!room) return res.status(404).json({ error: "Room not found" });
      if (room.hostId !== req.auth.uid) {
        return res.status(403).json({ error: "Only the host can delete this room" });
      }
      await Message.deleteMany({ roomId: room.roomId });
      await Rating.deleteMany({ roomId: room.roomId });
      await Room.deleteOne({ roomId: room.roomId });
      clearWebcamRoom(room.roomId);
      io.emit("rooms:update", await listRooms());
      io.to(`room:${room.roomId}`).emit("room:update", null);
      io.to(`room:${room.roomId}`).emit("webcam:members", {
        roomId: room.roomId,
        members: [],
      });
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  });

  router.get("/:roomId/messages", authRequired, async (req, res, next) => {
    try {
      const messages = await Message.find({ roomId: req.params.roomId }).sort({
        timestamp: 1,
      });
      res.json(messages.map(toMessage));
    } catch (e) {
      next(e);
    }
  });

  router.post("/:roomId/messages", authRequired, async (req, res, next) => {
    try {
      const { senderId, senderName = "", content, messageType = "chat" } = req.body || {};
      if (!content || !senderId) {
        return res.status(400).json({ error: "content and senderId are required" });
      }
      if (senderId !== req.auth.uid) {
        return res.status(403).json({ error: "Cannot send as another user" });
      }
      const room = await Room.findOne({ roomId: req.params.roomId });
      if (!room) return res.status(404).json({ error: "Room not found" });

      const message = await Message.create({
        messageId: uuidv4(),
        roomId: req.params.roomId,
        senderId,
        senderName,
        content,
        timestamp: new Date(),
        messageType,
      });
      const payload = toMessage(message);
      io.to(`room:${req.params.roomId}`).emit("message:new", payload);
      res.status(201).json(payload);
    } catch (e) {
      next(e);
    }
  });

  router.get("/:roomId/ratings/:userId", authRequired, async (req, res, next) => {
    try {
      const rating = await Rating.findOne({
        roomId: req.params.roomId,
        userId: req.params.userId,
      });
      res.json({ stars: rating?.stars ?? 0 });
    } catch (e) {
      next(e);
    }
  });

  router.post("/:roomId/ratings", authRequired, async (req, res, next) => {
    try {
      const { userId, stars } = req.body || {};
      if (!userId || !stars) {
        return res.status(400).json({ error: "userId and stars are required" });
      }
      if (userId !== req.auth.uid) {
        return res.status(403).json({ error: "Cannot rate as another user" });
      }
      const n = Number(stars);
      if (n < 1 || n > 5) {
        return res.status(400).json({ error: "stars must be 1–5" });
      }

      const room = await Room.findOne({ roomId: req.params.roomId });
      if (!room) return res.status(404).json({ error: "Room not found" });

      const existing = await Rating.findOne({ roomId: room.roomId, userId });
      if (existing) {
        existing.stars = n;
        existing.updatedAt = new Date();
        await existing.save();
      } else {
        await Rating.create({
          roomId: room.roomId,
          userId,
          stars: n,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }

      const all = await Rating.find({ roomId: room.roomId });
      const total = all.reduce((sum, r) => sum + r.stars, 0);
      room.totalRatings = all.length;
      room.averageRating = all.length ? total / all.length : 0;
      await room.save();

      const payload = toRoom(room);
      io.emit("rooms:update", await listRooms());
      io.to(`room:${room.roomId}`).emit("room:update", payload);
      res.json(payload);
    } catch (e) {
      next(e);
    }
  });

  return router;
}
