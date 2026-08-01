import jwt from "jsonwebtoken";
import { config } from "./config.js";
import { listRooms } from "./routes/rooms.js";
import { Friendship, toFriendship } from "./models/Friendship.js";
import { Message, toMessage } from "./models/Message.js";
import { Room, toRoom } from "./models/Room.js";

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
