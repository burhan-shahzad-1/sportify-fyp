/**
 * One-time Firestore → MongoDB migration.
 *
 * Prerequisites:
 * 1. Place Firebase service account JSON at server/serviceAccountKey.json
 * 2. Set MONGODB_URI in server/.env
 * 3. Optional: place firebase auth:export JSON at server/firebase-auth-export.json
 *    (includes passwordHash/salt for email users)
 * 4. Optional: set FIREBASE_SCRYPT_* in .env for migrated password verification
 *
 * Usage: npm run migrate
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import admin from "firebase-admin";
import mongoose from "mongoose";
import { config } from "../src/config.js";
import { User } from "../src/models/User.js";
import { Room } from "../src/models/Room.js";
import { Message } from "../src/models/Message.js";
import { Rating } from "../src/models/Rating.js";
import { Friendship } from "../src/models/Friendship.js";
import { Video } from "../src/models/Video.js";
import { Team } from "../src/models/Team.js";
import { Sport } from "../src/models/Sport.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value.toDate === "function") return value.toDate();
  if (typeof value._seconds === "number") return new Date(value._seconds * 1000);
  if (typeof value.seconds === "number") return new Date(value.seconds * 1000);
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function initFirebase() {
  const keyPath =
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    path.join(root, "serviceAccountKey.json");
  if (!fs.existsSync(keyPath)) {
    throw new Error(
      `Missing service account key at ${keyPath}. Download from Firebase Console → Project settings → Service accounts.`
    );
  }
  const serviceAccount = JSON.parse(fs.readFileSync(keyPath, "utf8"));
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: config.firebaseProjectId || serviceAccount.project_id,
  });
  return admin.firestore();
}

async function migrateAuthUsers() {
  const exportPath = path.join(root, "firebase-auth-export.json");
  const byLocalId = new Map();

  if (fs.existsSync(exportPath)) {
    const raw = JSON.parse(fs.readFileSync(exportPath, "utf8"));
    const users = raw.users || raw;
    for (const u of users) {
      byLocalId.set(u.localId, u);
    }
    console.log(`Loaded ${byLocalId.size} users from firebase-auth-export.json`);
  }

  // Also list via Admin SDK for Google IDs / emails
  let pageToken;
  let listed = 0;
  do {
    const result = await admin.auth().listUsers(1000, pageToken);
    for (const u of result.users) {
      listed += 1;
      const exported = byLocalId.get(u.uid) || {};
      const googleProvider = (u.providerData || []).find(
        (p) => p.providerId === "google.com"
      );
      const email = (u.email || exported.email || "").toLowerCase();
      if (!email) continue;

      await User.findOneAndUpdate(
        { uid: u.uid },
        {
          $set: {
            uid: u.uid,
            email,
            displayName:
              u.displayName ||
              exported.displayName ||
              email.split("@")[0] ||
              "Player",
            profilePicUrl: u.photoURL || "",
            googleId: googleProvider?.uid || null,
            firebaseHash: exported.passwordHash || null,
            firebaseSalt: exported.salt || null,
          },
          $setOnInsert: {
            role: "user",
            bio: "",
            favoriteTeams: [],
            createdAt: u.metadata?.creationTime
              ? new Date(u.metadata.creationTime)
              : new Date(),
          },
        },
        { upsert: true }
      );
    }
    pageToken = result.pageToken;
  } while (pageToken);

  console.log(`Auth users processed: ${listed}`);
}

async function migrateUsers(db) {
  const snap = await db.collection("users").get();
  let n = 0;
  for (const doc of snap.docs) {
    const data = doc.data();
    await User.findOneAndUpdate(
      { uid: doc.id },
      {
        $set: {
          uid: doc.id,
          email: (data.email || "").toLowerCase(),
          displayName: data.displayName || "Player",
          createdAt: toDate(data.createdAt) || new Date(),
          role: data.role || "user",
          bio: data.bio || "",
          profilePicUrl: data.profilePicUrl || "",
          favoriteTeams: data.favoriteTeams || [],
        },
      },
      { upsert: true }
    );
    n += 1;
  }
  console.log(`Firestore users upserted: ${n}`);
}

async function migrateRooms(db) {
  const snap = await db.collection("rooms").get();
  let rooms = 0;
  let messages = 0;
  let ratings = 0;

  for (const doc of snap.docs) {
    const data = doc.data();
    const roomId = doc.id;
    await Room.findOneAndUpdate(
      { roomId },
      {
        $set: {
          roomId,
          name: data.name || "",
          description: data.description || "",
          roomType: data.roomType || "public",
          contentId: data.contentId || "",
          participants: data.participants || [],
          createdAt: toDate(data.createdAt) || new Date(),
          hostId: data.hostId || "",
          privacySettings: data.privacySettings || {},
          roomCode: data.roomCode || "",
          team1Name: data.team1Name || "",
          team2Name: data.team2Name || "",
          competitiveFeatures: data.competitiveFeatures || {},
          averageRating: data.averageRating || 0,
          totalRatings: data.totalRatings || 0,
        },
      },
      { upsert: true }
    );
    rooms += 1;

    const msgSnap = await db.collection("rooms").doc(roomId).collection("messages").get();
    for (const m of msgSnap.docs) {
      const md = m.data();
      await Message.findOneAndUpdate(
        { messageId: m.id },
        {
          $set: {
            messageId: m.id,
            roomId,
            senderId: md.senderId || "",
            senderName: md.senderName || "",
            content: md.content || "",
            timestamp: toDate(md.timestamp) || new Date(),
            messageType: md.messageType || "chat",
          },
        },
        { upsert: true }
      );
      messages += 1;
    }

    const ratingSnap = await db.collection("rooms").doc(roomId).collection("ratings").get();
    for (const r of ratingSnap.docs) {
      const rd = r.data();
      await Rating.findOneAndUpdate(
        { roomId, userId: r.id },
        {
          $set: {
            roomId,
            userId: r.id,
            stars: rd.stars || 0,
            createdAt: toDate(rd.createdAt) || new Date(),
            updatedAt: toDate(rd.updatedAt) || new Date(),
          },
        },
        { upsert: true }
      );
      ratings += 1;
    }
  }

  console.log(`Rooms: ${rooms}, messages: ${messages}, ratings: ${ratings}`);
}

async function migrateFriendships(db) {
  const snap = await db.collection("friendships").get();
  let n = 0;
  for (const doc of snap.docs) {
    const data = doc.data();
    await Friendship.findOneAndUpdate(
      { friendshipId: doc.id },
      {
        $set: {
          friendshipId: doc.id,
          user1Id: data.user1Id || "",
          user2Id: data.user2Id || "",
          status: data.status || "pending",
          createdAt: toDate(data.createdAt) || new Date(),
        },
      },
      { upsert: true }
    );
    n += 1;
  }
  console.log(`Friendships: ${n}`);
}

async function migrateVideos(db) {
  const snap = await db.collection("videos").get();
  let n = 0;
  for (const doc of snap.docs) {
    const data = doc.data();
    const contentId = data.contentId || data.contenId || doc.id;
    let thumbnailUrl = data.thumbnailUrl ?? "";
    if (thumbnailUrl && typeof thumbnailUrl === "object") {
      thumbnailUrl = thumbnailUrl.youtube || Object.values(thumbnailUrl)[0] || "";
    }
    await Video.findOneAndUpdate(
      { contentId },
      {
        $set: {
          contentId,
          title: data.title || "",
          description: data.description || "",
          duration: data.duration || 0,
          uploadDate: toDate(data.uploadDate),
          uploaderId: data.uploaderId || "",
          category: data.category || "",
          language: data.language || "",
          tags: data.tags || [],
          teams: data.teams || [],
          thumbnailUrl,
          averageRating: data.averageRating || 0,
          videoUrls: data.videoUrls ?? "",
          detailViews: data.detailViews || 0,
          isFeatured: data.isFeatured || false,
        },
      },
      { upsert: true }
    );
    n += 1;
  }
  console.log(`Videos: ${n}`);
}

async function migrateTeams(db) {
  const snap = await db.collection("teams").get();
  let n = 0;
  for (const doc of snap.docs) {
    const data = doc.data();
    const id = data.id || data.idTeam || doc.id;
    await Team.findOneAndUpdate(
      { id },
      {
        $set: {
          id,
          name: data.name || data.strTeam || "",
          logoUrl: data.logoUrl || data.strTeamBadge || "",
          sport: data.sport || data.strSport || "",
          country: data.country || data.strCountry || "",
          league: data.league || data.strLeague || "",
          description: data.description || "",
        },
      },
      { upsert: true }
    );
    n += 1;
  }
  console.log(`Teams: ${n}`);
}

async function migrateSports(db) {
  const snap = await db.collection("sports").get();
  let n = 0;
  for (const doc of snap.docs) {
    const data = doc.data();
    const id = data.id || data.idSport || doc.id;
    await Sport.findOneAndUpdate(
      { id },
      {
        $set: {
          id,
          name: data.name || data.strSport || "",
          logoUrl: data.logoUrl || data.strSportThumb || "",
          description: data.description || "",
        },
      },
      { upsert: true }
    );
    n += 1;
  }
  console.log(`Sports: ${n}`);
}

async function main() {
  console.log("Connecting to MongoDB…");
  await mongoose.connect(config.mongoUri);
  const db = initFirebase();

  console.log("Migrating Auth users…");
  await migrateAuthUsers();
  console.log("Migrating Firestore users…");
  await migrateUsers(db);
  console.log("Migrating rooms / messages / ratings…");
  await migrateRooms(db);
  console.log("Migrating friendships…");
  await migrateFriendships(db);
  console.log("Migrating videos…");
  await migrateVideos(db);
  console.log("Migrating teams…");
  await migrateTeams(db);
  console.log("Migrating sports…");
  await migrateSports(db);

  console.log("Migration complete.");
  console.log("\nCounts in MongoDB:");
  const dbMongo = mongoose.connection.db;
  for (const name of [
    "users",
    "rooms",
    "messages",
    "ratings",
    "friendships",
    "videos",
    "teams",
    "sports",
  ]) {
    let n = 0;
    try {
      n = await dbMongo.collection(name).countDocuments();
    } catch {
      /* collection may not exist yet */
    }
    console.log(`  ${name}: ${n}`);
  }
  await mongoose.disconnect();
  process.exit(0);
}

main().catch(async (err) => {
  console.error("Migration failed:", err);
  try {
    await mongoose.disconnect();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
