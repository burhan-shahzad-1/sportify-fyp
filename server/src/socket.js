import jwt from "jsonwebtoken";
import { config } from "./config.js";
import { listRooms } from "./routes/rooms.js";
import { Friendship, toFriendship } from "./models/Friendship.js";
import { Message, toMessage } from "./models/Message.js";
import { Room, toRoom, toRoomFor } from "./models/Room.js";
import { User } from "./models/User.js";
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

/** roomId -> Map<uid, socket count>. Signaling presence only; media never touches the server. */
const matchPresence = new Map();
/** roomId -> { hostUid, socketId } while the host is publishing. */
const matchLive = new Map();
/** roomId -> shared YouTube position. Media stays on YouTube; this is only the clock. */
const playback = new Map();

function playbackSnapshot(roomId) {
  const state = playback.get(roomId);
  if (!state) {
    return {
      roomId,
      videoId: null,
      seconds: 0,
      playing: false,
      updatedAt: Date.now(),
      by: null,
    };
  }
  let seconds = state.seconds;
  if (state.playing) seconds += (Date.now() - state.updatedAt) / 1000;
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  return {
    roomId,
    videoId: state.videoId,
    seconds,
    playing: state.playing,
    updatedAt: Date.now(),
    by: state.by,
  };
}

function emitPlayback(io, roomId, target) {
  const payload = playbackSnapshot(roomId);
  if (target) target.emit("playback:state", payload);
  else io.to(`room:${roomId}`).emit("playback:state", payload);
}

function addMatchPresence(roomId, uid) {
  let members = matchPresence.get(roomId);
  if (!members) {
    members = new Map();
    matchPresence.set(roomId, members);
  }
  members.set(uid, (members.get(uid) || 0) + 1);
}

function removeMatchPresence(roomId, uid) {
  const members = matchPresence.get(roomId);
  if (!members) return false;
  const next = (members.get(uid) || 0) - 1;
  if (next <= 0) {
    members.delete(uid);
    if (members.size === 0) matchPresence.delete(roomId);
    return true;
  }
  members.set(uid, next);
  return false;
}

function emitMatchStatusToRoom(io, roomId, payload) {
  const uids = new Set(matchPresence.get(roomId)?.keys() ?? []);
  if (payload.hostUid) uids.add(payload.hostUid);
  for (const uid of uids) {
    io.to(`user:${uid}`).emit("match:status", payload);
  }
  io.to(`room:${roomId}`).emit("match:status", payload);
}

function endMatch(io, roomId) {
  const session = matchLive.get(roomId);
  if (!session) return;
  matchLive.delete(roomId);
  emitMatchStatusToRoom(io, roomId, {
    roomId,
    live: false,
    hostUid: session.hostUid,
  });
}

function emitMatchStatus(socket, roomId) {
  const session = matchLive.get(roomId);
  socket.emit("match:status", {
    roomId,
    live: Boolean(session),
    hostUid: session?.hostUid ?? null,
  });
}

function trackMatchJoin(io, socket, roomId) {
  if (!roomId) return;
  emitMatchStatus(socket, roomId);
  if (socket.matchRooms.has(roomId)) return;
  socket.matchRooms.add(roomId);
  addMatchPresence(roomId, socket.uid);
  const session = matchLive.get(roomId);
  if (session && socket.id !== session.socketId && socket.uid !== session.hostUid) {
    io.to(session.socketId).emit("match:viewer-joined", {
      roomId,
      socketId: socket.id,
    });
  }
}

function trackMatchLeave(io, socket, roomId) {
  if (!roomId || !socket.matchRooms?.has(roomId)) return;
  socket.matchRooms.delete(roomId);
  removeMatchPresence(roomId, socket.uid);
  const session = matchLive.get(roomId);
  if (!session) return;
  if (session.socketId === socket.id) {
    endMatch(io, roomId);
    return;
  }
  io.to(session.socketId).emit("match:viewer-left", {
    roomId,
    socketId: socket.id,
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
    socket.webcamRooms = new Set();
    socket.matchRooms = new Set();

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
        trackMatchJoin(io, socket, roomId);
        const room = await Room.findOne({ roomId });
        socket.emit("room:update", toRoomFor(room, socket.uid));
        const messages = await Message.find({ roomId }).sort({ timestamp: 1 });
        socket.emit("messages:update", { roomId, messages: messages.map(toMessage) });
        emitPlayback(io, roomId, socket);
      } catch (e) {
        console.error("room:subscribe", e);
      }
    });

    socket.on("room:unsubscribe", (roomId) => {
      if (!roomId) return;
      socket.leave(`room:${roomId}`);
      trackMatchLeave(io, socket, roomId);
    });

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

    socket.on("match:hello", (payload = {}, ack) => {
      const roomId = payload.roomId;
      const reply = (body) => {
        if (typeof ack === "function") ack(body);
      };
      if (!roomId) {
        reply({ error: "roomId required" });
        return;
      }
      socket.join(`room:${roomId}`);
      trackMatchJoin(io, socket, roomId);
      const session = matchLive.get(roomId);
      reply({
        ok: true,
        roomId,
        live: Boolean(session),
        hostUid: session?.hostUid ?? null,
      });
    });

    socket.on("match:start", async (payload = {}, ack) => {
      const roomId = payload.roomId;
      const reply = (body) => {
        if (typeof ack === "function") ack(body);
      };
      if (!roomId) {
        reply({ error: "roomId required" });
        return;
      }
      try {
        const room = await Room.findOne({ roomId });
        if (!room || room.hostId !== socket.uid) {
          reply({ error: "Only the room host can go live" });
          return;
        }
        const actor = await User.findOne({ uid: socket.uid }).select("role");
        if (actor?.role === "admin") {
          reply({ error: "Admins use embedded videos. Go live is for club accounts." });
          return;
        }
        if (matchLive.has(roomId)) {
          reply({ error: "This room is already live" });
          return;
        }
        await socket.join(`room:${roomId}`);
        if (!socket.matchRooms.has(roomId)) {
          socket.matchRooms.add(roomId);
          addMatchPresence(roomId, socket.uid);
        }
        matchLive.set(roomId, { hostUid: socket.uid, socketId: socket.id });
        const roomSockets = await io.in(`room:${roomId}`).fetchSockets();
        const viewers = roomSockets.map((peer) => peer.id).filter((id) => id !== socket.id);
        emitMatchStatusToRoom(io, roomId, {
          roomId,
          live: true,
          hostUid: socket.uid,
        });
        reply({ ok: true, viewers });
      } catch (e) {
        console.error("match:start", e);
        reply({ error: "Could not start the match stream" });
      }
    });

    socket.on("match:frame", (payload = {}) => {
      const roomId = payload.roomId;
      const frame = payload.frame;
      if (!roomId || !frame) return;
      const session = matchLive.get(roomId);
      if (!session || session.socketId !== socket.id) return;
      const size = frame.byteLength || frame.length || 0;
      if (size < 1 || size > 250000) return;
      socket.to(`room:${roomId}`).emit("match:frame", { roomId, frame });
    });

    socket.on("match:audio", (payload = {}) => {
      const roomId = payload.roomId;
      const pcm = payload.pcm;
      if (!roomId || !pcm) return;
      const session = matchLive.get(roomId);
      if (!session || session.socketId !== socket.id) return;
      const size = pcm.byteLength || pcm.length || 0;
      if (size < 2 || size > 32000) return;
      socket.to(`room:${roomId}`).emit("match:audio", { roomId, pcm });
    });

    socket.on("match:stop", (payload = {}, ack) => {
      const roomId = payload.roomId;
      const reply = (body) => {
        if (typeof ack === "function") ack(body);
      };
      if (!roomId) {
        reply({ error: "roomId required" });
        return;
      }
      const session = matchLive.get(roomId);
      if (!session) {
        reply({ ok: true });
        return;
      }
      if (session.hostUid !== socket.uid) {
        reply({ error: "Only the room host can stop the match" });
        return;
      }
      endMatch(io, roomId);
      reply({ ok: true });
    });

    // Offers, answers, and ICE only. Video RTP stays on the WebRTC peer connection.
    socket.on("match:signal", (payload = {}) => {
      const { roomId, to, type, sdp, candidate } = payload;
      if (!roomId || !to || !type) return;
      if (type !== "offer" && type !== "answer" && type !== "ice") return;
      const session = matchLive.get(roomId);
      if (!session) return;
      const target = io.sockets.sockets.get(to);
      if (!target || target.id === socket.id) return;
      const hostSocketId = session.socketId;
      const betweenHostAndViewer =
        (socket.id === hostSocketId && to !== hostSocketId) ||
        (to === hostSocketId && socket.id !== hostSocketId);
      if (!betweenHostAndViewer) return;
      const roomName = `room:${roomId}`;
      if (!socket.rooms.has(roomName) || !target.rooms.has(roomName)) return;
      io.to(to).emit("match:signal", {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        roomId,
        from: socket.id,
        to,
        type,
        sdp,
        candidate: candidate ?? null,
      });
    });

    socket.on("playback:hello", (payload = {}) => {
      const roomId = payload.roomId;
      if (!roomId) return;
      socket.join(`room:${roomId}`);
      emitPlayback(io, roomId, socket);
    });

    socket.on("playback:update", async (payload = {}) => {
      const roomId = payload.roomId;
      const videoId = typeof payload.videoId === "string" ? payload.videoId : "";
      const seconds = Number(payload.seconds);
      if (!roomId || !/^[\w-]{11}$/.test(videoId)) return;
      if (!Number.isFinite(seconds) || seconds < 0 || seconds > 60 * 60 * 12) return;
      if (!socket.rooms.has(`room:${roomId}`)) return;
      try {
        const room = await Room.findOne({ roomId }).select("hostId");
        if (!room || room.hostId !== socket.uid) return;
        playback.set(roomId, {
          videoId,
          seconds,
          playing: Boolean(payload.playing),
          updatedAt: Date.now(),
          by: socket.uid,
        });
        emitPlayback(io, roomId);
      } catch (e) {
        console.error("playback:update", e);
      }
    });

    socket.on("disconnect", () => {
      for (const roomId of socket.webcamRooms || []) {
        removeMember(roomId, socket.uid);
        emitWebcamMembers(io, roomId);
      }
      for (const roomId of [...(socket.matchRooms || [])]) {
        trackMatchLeave(io, socket, roomId);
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
