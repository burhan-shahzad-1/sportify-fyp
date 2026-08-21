import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { Friendship, toFriendship } from "../models/Friendship.js";
import { authRequired } from "../middleware/auth.js";

export function createFriendsRouter(io) {
  const router = Router();

  async function friendshipsFor(uid) {
    const docs = await Friendship.find({
      $or: [{ user1Id: uid }, { user2Id: uid }],
    }).sort({ createdAt: -1 });
    return docs.map(toFriendship);
  }

  function emitForUsers(...uids) {
    for (const uid of new Set(uids.filter(Boolean))) {
      friendshipsFor(uid).then((list) => {
        io.to(`user:${uid}`).emit("friends:update", list);
      });
    }
  }

  router.get("/", authRequired, async (req, res, next) => {
    try {
      res.json(await friendshipsFor(req.auth.uid));
    } catch (e) {
      next(e);
    }
  });

  router.get("/between", authRequired, async (req, res, next) => {
    try {
      const a = String(req.query.a || "");
      const b = String(req.query.b || "");
      if (!a || !b) return res.status(400).json({ error: "a and b are required" });
      const doc =
        (await Friendship.findOne({ user1Id: a, user2Id: b })) ||
        (await Friendship.findOne({ user1Id: b, user2Id: a }));
      res.json(doc ? toFriendship(doc) : null);
    } catch (e) {
      next(e);
    }
  });

  router.post("/request", authRequired, async (req, res, next) => {
    try {
      const { fromUid, toUid } = req.body || {};
      if (!fromUid || !toUid) {
        return res.status(400).json({ error: "fromUid and toUid are required" });
      }
      if (fromUid !== req.auth.uid) {
        return res.status(403).json({ error: "Cannot send request as another user" });
      }
      if (fromUid === toUid) {
        return res.status(400).json({ error: "Cannot friend yourself" });
      }

      const existing =
        (await Friendship.findOne({ user1Id: fromUid, user2Id: toUid })) ||
        (await Friendship.findOne({ user1Id: toUid, user2Id: fromUid }));
      if (existing) {
        return res.json(toFriendship(existing));
      }

      const friendship = await Friendship.create({
        friendshipId: uuidv4(),
        user1Id: fromUid,
        user2Id: toUid,
        status: "pending",
        createdAt: new Date(),
      });
      emitForUsers(fromUid, toUid);
      res.status(201).json(toFriendship(friendship));
    } catch (e) {
      next(e);
    }
  });

  router.post("/:friendshipId/accept", authRequired, async (req, res, next) => {
    try {
      const friendship = await Friendship.findOne({
        friendshipId: req.params.friendshipId,
      });
      if (!friendship) return res.status(404).json({ error: "Not found" });
      if (friendship.user2Id !== req.auth.uid) {
        return res.status(403).json({ error: "Only the recipient can accept" });
      }
      friendship.status = "accepted";
      await friendship.save();
      emitForUsers(friendship.user1Id, friendship.user2Id);
      res.json(toFriendship(friendship));
    } catch (e) {
      next(e);
    }
  });

  router.delete("/:friendshipId", authRequired, async (req, res, next) => {
    try {
      const friendship = await Friendship.findOne({
        friendshipId: req.params.friendshipId,
      });
      if (!friendship) return res.status(404).json({ error: "Not found" });
      if (
        friendship.user1Id !== req.auth.uid &&
        friendship.user2Id !== req.auth.uid
      ) {
        return res.status(403).json({ error: "Not allowed" });
      }
      const { user1Id, user2Id } = friendship;
      await Friendship.deleteOne({ friendshipId: friendship.friendshipId });
      emitForUsers(user1Id, user2Id);
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  });

  return router;
}
