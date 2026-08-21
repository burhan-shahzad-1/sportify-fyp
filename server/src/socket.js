import jwt from "jsonwebtoken";
import { config } from "./config.js";
import { listRooms } from "./routes/rooms.js";
import { Friendship, toFriendship } from "./models/Friendship.js";
import { Message, toMessage } from "./models/Message.js";
import { Room, toRoom } from "./models/Room.js";
import {
  MAX_LIVE_CAMERAS,
  listMembers,
  othersWithCamera,
  removeMember,
  upsertMember,
} from "./webcamPresence.js";

function emitWebcamMembers(io, roomId) {
  io.to(`room:${roomId}`).emit("webcam:members", {
    roomId,
    members: listMembers(roomId),
  });
}

export function setupSocket(io) {
  io.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers.authorization || "").replace(/^Bearer\s+/i, "");
      if (!token) return next(new Error("Authentication required"));
      const payload = jwt.verify(token, config.jwtSecret);
      socket.uid = payload.uid;
      next();
    } catch {
      next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(`user:${socket.uid}`);

    socket.on("rooms:subscribe", async () => {
      try {
        socket.emit("rooms:update", await listRooms());
      } catch (e) {
        console.error("rooms:subscribe", e);
      }
    });

    socket.on("room:subscribe", async (roomId) => {
      try {
        if (!roomId) return;
        socket.join(`room:${roomId}`);
        const room = await Room.findOne({ roomId });
        socket.emit("room:update", toRoom(room));
        const messages = await Message.find({ roomId }).sort({ timestamp: 1 });
        socket.emit("messages:update", { roomId, messages: messages.map(toMessage) });
      } catch (e) {
        console.error("room:subscribe", e);
      }
    });

    socket.on("room:unsubscribe", (roomId) => {
      if (roomId) socket.leave(`room:${roomId}`);
    });

    socket.webcamRooms = new Set();

    socket.on("webcam:join", (payload = {}, ack) => {
      const roomId = payload.roomId;
      if (!roomId) return;
      socket.webcamRooms.add(roomId);
      upsertMember(roomId, socket.uid, {
        displayName: payload.displayName,
        cameraOn: Boolean(payload.cameraOn),
      });
      emitWebcamMembers(io, roomId);
      if (typeof ack === "function") ack({ ok: true, members: listMembers(roomId) });
    });

    socket.on("webcam:leave", (payload = {}) => {
      const roomId = payload.roomId;
      if (!roomId) return;
      socket.webcamRooms.delete(roomId);
      removeMember(roomId, socket.uid);
      emitWebcamMembers(io, roomId);
    });

    socket.on("webcam:touch", (payload = {}) => {
      const roomId = payload.roomId;
      if (!roomId) return;
      upsertMember(roomId, socket.uid, {
        displayName: payload.displayName,
        cameraOn: payload.cameraOn,
      });
      emitWebcamMembers(io, roomId);
    });

    socket.on("webcam:assert-slot", (payload = {}, ack) => {
      const roomId = payload.roomId;
      if (!roomId) {
        if (typeof ack === "function") ack({ error: "roomId required" });
        return;
      }
      if (othersWithCamera(roomId, socket.uid) >= MAX_LIVE_CAMERAS) {
        if (typeof ack === "function") ack({ error: "limit" });
        return;
      }
      if (typeof ack === "function") ack({ ok: true });
    });

    socket.on("webcam:set-camera", (payload = {}, ack) => {
      const roomId = payload.roomId;
      if (!roomId) {
        if (typeof ack === "function") ack({ error: "roomId required" });
        return;
      }
      const cameraOn = Boolean(payload.cameraOn);
      if (cameraOn && othersWithCamera(roomId, socket.uid) >= MAX_LIVE_CAMERAS) {
        if (typeof ack === "function") ack({ error: "limit" });
        return;
      }
      socket.webcamRooms.add(roomId);
      upsertMember(roomId, socket.uid, {
        displayName: payload.displayName,
        cameraOn,
      });
      emitWebcamMembers(io, roomId);
      if (typeof ack === "function") ack({ ok: true });
    });

    socket.on("webcam:signal", (payload = {}) => {
      const { roomId, to, type, sdp, candidate } = payload;
      if (!to || !type) return;
      io.to(`user:${to}`).emit("webcam:signal", {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        roomId,
        from: socket.uid,
        to,
        type,
        sdp,
        candidate: candidate ?? null,
      });
    });

    socket.on("disconnect", () => {
      for (const roomId of socket.webcamRooms || []) {
        removeMember(roomId, socket.uid);
        emitWebcamMembers(io, roomId);
      }
    });

    socket.on("friends:subscribe", async () => {
      try {
        const docs = await Friendship.find({
          $or: [{ user1Id: socket.uid }, { user2Id: socket.uid }],
        }).sort({ createdAt: -1 });
        socket.emit("friends:update", docs.map(toFriendship));
      } catch (e) {
        console.error("friends:subscribe", e);
      }
    });
  });
}
