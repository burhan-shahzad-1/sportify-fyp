import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import { v4 as uuidv4 } from "uuid";
import { config } from "../config.js";
import { User } from "../models/User.js";
import { authRequired, loadUser, signToken } from "../middleware/auth.js";
import { hashPassword, toPublicUser, verifyPassword } from "../utils/passwords.js";

const router = Router();
const googleClient = config.googleClientId
  ? new OAuth2Client(config.googleClientId)
  : null;

router.post("/signup", async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: "Password should be at least 6 characters." });
    }
    const normalized = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: normalized });
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const uid = uuidv4();
    const user = await User.create({
      uid,
      email: normalized,
      displayName: (name && String(name).trim()) || normalized.split("@")[0] || "Player",
      passwordHash: await hashPassword(password),
      role: "user",
      bio: "",
      profilePicUrl: "",
      favoriteTeams: [],
      createdAt: new Date(),
    });

    const token = signToken(user);
    res.status(201).json({ token, user: toPublicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }
    const user = await User.findOne({ email: String(email).trim().toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    const ok = await verifyPassword(user, password);
    if (!ok) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    res.json({ token: signToken(user), user: toPublicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.post("/google", async (req, res, next) => {
  try {
    const { credential } = req.body || {};
    if (!credential) {
      return res.status(400).json({ error: "Google credential is required" });
    }
    if (!googleClient || !config.googleClientId) {
      return res.status(500).json({ error: "Google sign-in is not configured on the server" });
    }

    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: config.googleClientId,
      });
      payload = ticket.getPayload();
    } catch {
      return res.status(401).json({ error: "Google sign-in could not be verified. Please try again." });
    }
    if (!payload?.email || !payload.sub) {
      return res.status(401).json({ error: "Invalid Google token" });
    }

    const email = payload.email.toLowerCase();
    let user =
      (await User.findOne({ googleId: payload.sub })) ||
      (await User.findOne({ email }));

    if (user) {
      if (!user.googleId) user.googleId = payload.sub;
      if (!user.profilePicUrl && payload.picture) user.profilePicUrl = payload.picture;
      if (!user.displayName && payload.name) user.displayName = payload.name;
      await user.save();
    } else {
      user = await User.create({
        uid: uuidv4(),
        email,
        googleId: payload.sub,
        displayName: payload.name || email.split("@")[0] || "Player",
        profilePicUrl: payload.picture || "",
        role: "user",
        bio: "",
        favoriteTeams: [],
        createdAt: new Date(),
      });
    }

    res.json({ token: signToken(user), user: toPublicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.get("/me", authRequired, loadUser, (req, res) => {
  res.json({ user: toPublicUser(req.user) });
});

router.post("/change-password", authRequired, loadUser, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "Current and new password are required" });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: "Password should be at least 6 characters." });
    }
    if (!req.user.passwordHash && !req.user.firebaseHash) {
      return res.status(400).json({ error: "Not signed in with email/password." });
    }
    const ok = await verifyPassword(req.user, currentPassword);
    if (!ok) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }
    req.user.passwordHash = await hashPassword(newPassword);
    req.user.firebaseHash = undefined;
    req.user.firebaseSalt = undefined;
    await req.user.save();
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
