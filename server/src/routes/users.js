import { Router } from "express";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import { v4 as uuidv4 } from "uuid";
import { User } from "../models/User.js";
import { authRequired, loadUser } from "../middleware/auth.js";
import { toPublicUser } from "../utils/passwords.js";

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.join(__dirname, "..", "..", "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || ".jpg";
    cb(null, `${req.auth.uid}-${uuidv4()}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.get("/search", authRequired, async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim().toLowerCase();
    const excludeUid = String(req.query.excludeUid || req.auth.uid);
    if (!q) return res.json([]);
    const users = await User.find({
      uid: { $ne: excludeUid },
      $or: [
        { displayName: { $regex: q, $options: "i" } },
        { email: { $regex: q, $options: "i" } },
      ],
    }).limit(50);
    res.json(users.map(toPublicUser));
  } catch (e) {
    next(e);
  }
});

router.get("/batch", authRequired, async (req, res, next) => {
  try {
    const uids = String(req.query.uids || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (uids.length === 0) return res.json([]);
    const users = await User.find({ uid: { $in: uids } });
    res.json(users.map(toPublicUser));
  } catch (e) {
    next(e);
  }
});

router.get("/:uid", authRequired, async (req, res, next) => {
  try {
    const user = await User.findOne({ uid: req.params.uid });
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(toPublicUser(user));
  } catch (e) {
    next(e);
  }
});

router.patch("/:uid", authRequired, loadUser, async (req, res, next) => {
  try {
    if (req.params.uid !== req.auth.uid) {
      return res.status(403).json({ error: "Cannot edit another user's profile" });
    }
    const pic = req.body?.profilePicUrl;
    if (pic !== undefined) {
      const ok =
        typeof pic === "string" &&
        pic.length <= 1_000_000 &&
        (pic === "" || /^(data:image\/(jpeg|png|webp);base64,|https?:\/\/|\/uploads\/)/.test(pic));
      if (!ok) return res.status(400).json({ error: "Invalid profile picture." });
    }
    const allowed = ["displayName", "bio", "favoriteTeams", "profilePicUrl"];
    for (const key of allowed) {
      if (req.body?.[key] !== undefined) {
        req.user[key] = req.body[key];
      }
    }
    await req.user.save();
    res.json(toPublicUser(req.user));
  } catch (e) {
    next(e);
  }
});

router.post(
  "/:uid/avatar",
  authRequired,
  loadUser,
  upload.single("avatar"),
  async (req, res, next) => {
    try {
      if (req.params.uid !== req.auth.uid) {
        return res.status(403).json({ error: "Cannot edit another user's profile" });
      }
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }
      req.user.profilePicUrl = `/uploads/${req.file.filename}`;
      await req.user.save();
      res.json(toPublicUser(req.user));
    } catch (e) {
      next(e);
    }
  }
);

export default router;
