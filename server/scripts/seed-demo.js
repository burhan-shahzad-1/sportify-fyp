/**
 * Seed MongoDB with demo data for frontend development.
 *
 * Usage: npm run seed
 *
 * Demo login:
 *   email:    demo@sportify.app
 *   password: demo1234
 */
import mongoose from "mongoose";
import { v4 as uuidv4 } from "uuid";
import { config } from "../src/config.js";
import { hashPassword } from "../src/utils/passwords.js";
import { User } from "../src/models/User.js";
import { Room } from "../src/models/Room.js";
import { Message } from "../src/models/Message.js";
import { Rating } from "../src/models/Rating.js";
import { Friendship } from "../src/models/Friendship.js";
import { Video } from "../src/models/Video.js";
import { Team } from "../src/models/Team.js";
import { Sport } from "../src/models/Sport.js";

const DEMO_PASSWORD = "demo1234";

const sports = [
  {
    id: "football",
    name: "Football",
    logoUrl: "https://www.thesportsdb.com/images/media/sport/football.png",
    description: "The beautiful game — clubs, leagues, and live watch parties.",
  },
  {
    id: "cricket",
    name: "Cricket",
    logoUrl: "https://www.thesportsdb.com/images/media/sport/cricket.png",
    description: "T20, ODI, and Test cricket streams with friends.",
  },
  {
    id: "basketball",
    name: "Basketball",
    logoUrl: "https://www.thesportsdb.com/images/media/sport/basketball.png",
    description: "NBA and international hoops, live from tip-off.",
  },
  {
    id: "tennis",
    name: "Tennis",
    logoUrl: "https://www.thesportsdb.com/images/media/sport/tennis.png",
    description: "Grand Slams and tour finals — watch together.",
  },
];

const teams = [
  {
    id: "arsenal",
    name: "Arsenal",
    sport: "Football",
    country: "England",
    league: "Premier League",
    logoUrl: "https://upload.wikimedia.org/wikipedia/en/5/53/Arsenal_FC.svg",
    description: "North London club, Gunners forever.",
  },
  {
    id: "liverpool",
    name: "Liverpool",
    sport: "Football",
    country: "England",
    league: "Premier League",
    logoUrl: "https://upload.wikimedia.org/wikipedia/en/0/0c/Liverpool_FC.svg",
    description: "You'll Never Walk Alone.",
  },
  {
    id: "manchester-city",
    name: "Manchester City",
    sport: "Football",
    country: "England",
    league: "Premier League",
    logoUrl:
      "https://upload.wikimedia.org/wikipedia/en/e/eb/Manchester_City_FC_badge.svg",
    description: "Citizens of Manchester.",
  },
  {
    id: "real-madrid",
    name: "Real Madrid",
    sport: "Football",
    country: "Spain",
    league: "La Liga",
    logoUrl: "https://upload.wikimedia.org/wikipedia/en/5/56/Real_Madrid_CF.svg",
    description: "Los Blancos — European royalty.",
  },
  {
    id: "barcelona",
    name: "FC Barcelona",
    sport: "Football",
    country: "Spain",
    league: "La Liga",
    logoUrl:
      "https://upload.wikimedia.org/wikipedia/en/4/47/FC_Barcelona_%28crest%29.svg",
    description: "Més que un club.",
  },
  {
    id: "pakistan",
    name: "Pakistan",
    sport: "Cricket",
    country: "Pakistan",
    league: "International",
    logoUrl: "https://upload.wikimedia.org/wikipedia/commons/3/32/Flag_of_Pakistan.svg",
    description: "Green shirts — cricket powerhouse.",
  },
  {
    id: "india",
    name: "India",
    sport: "Cricket",
    country: "India",
    league: "International",
    logoUrl: "https://upload.wikimedia.org/wikipedia/en/4/41/Flag_of_India.svg",
    description: "Men in Blue.",
  },
  {
    id: "lakers",
    name: "Los Angeles Lakers",
    sport: "Basketball",
    country: "USA",
    league: "NBA",
    logoUrl:
      "https://upload.wikimedia.org/wikipedia/commons/3/3c/Los_Angeles_Lakers_logo.svg",
    description: "Purple and gold.",
  },
  {
    id: "warriors",
    name: "Golden State Warriors",
    sport: "Basketball",
    country: "USA",
    league: "NBA",
    logoUrl:
      "https://upload.wikimedia.org/wikipedia/en/0/01/Golden_State_Warriors_logo.svg",
    description: "Splash Brothers era.",
  },
  {
    id: "celtics",
    name: "Boston Celtics",
    sport: "Basketball",
    country: "USA",
    league: "NBA",
    logoUrl: "https://upload.wikimedia.org/wikipedia/en/8/8f/Boston_Celtics.svg",
    description: "17 banners and counting.",
  },
];

/** Public YouTube sports clips for watch-party embeds */
const videoDefs = [
  {
    contentId: "pl-highlights-1",
    title: "Premier League — Best Goals of the Season",
    description: "Unbelievable strikes from the top flight.",
    category: "Football",
    tags: ["premier league", "goals", "highlights"],
    teams: ["Arsenal", "Liverpool", "Manchester City"],
    youtubeId: "jNQXAC9IVRw",
    isFeatured: true,
  },
  {
    contentId: "el-clasico-1",
    title: "El Clásico — Extended Highlights",
    description: "Real Madrid vs Barcelona — the rivalry match.",
    category: "Football",
    tags: ["el clasico", "la liga", "rivalry"],
    teams: ["Real Madrid", "FC Barcelona"],
    youtubeId: "aqz-KE-bpKQ",
    isFeatured: true,
  },
  {
    contentId: "pak-ind-1",
    title: "Pakistan vs India — T20 Thriller",
    description: "Asia Cup intensity from ball one.",
    category: "Cricket",
    tags: ["t20", "asia cup", "rivalry"],
    teams: ["Pakistan", "India"],
    youtubeId: "ScMzIvxBSi4",
    isFeatured: true,
  },
  {
    contentId: "nba-finals-1",
    title: "NBA Finals — Game Night Highlights",
    description: "Clutch shots and alley-oops.",
    category: "Basketball",
    tags: ["nba", "finals", "highlights"],
    teams: ["Los Angeles Lakers", "Golden State Warriors"],
    youtubeId: "eIho2S0ZahI",
    isFeatured: false,
  },
  {
    contentId: "tennis-final-1",
    title: "Grand Slam Final — Match Point Moments",
    description: "Championship point drama.",
    category: "Tennis",
    tags: ["grand slam", "final", "tennis"],
    teams: [],
    youtubeId: "LXb3EKWsInQ",
    isFeatured: false,
  },
];

function daysAgo(n) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}

async function main() {
  console.log("Connecting to MongoDB…");
  await mongoose.connect(config.mongoUri);

  console.log("Clearing previous demo collections…");
  await Promise.all([
    User.deleteMany({}),
    Room.deleteMany({}),
    Message.deleteMany({}),
    Rating.deleteMany({}),
    Friendship.deleteMany({}),
    Video.deleteMany({}),
    Team.deleteMany({}),
    Sport.deleteMany({}),
  ]);

  console.log("Seeding sports…");
  await Sport.insertMany(sports);

  console.log("Seeding teams…");
  await Team.insertMany(teams);

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const demo = {
    uid: "demo-user-001",
    email: "demo@sportify.app",
    displayName: "Demo Player",
    role: "user",
    bio: "Watching every big match. Join my rooms!",
    profilePicUrl: "",
    favoriteTeams: ["Arsenal", "Pakistan", "Los Angeles Lakers"],
    passwordHash,
    createdAt: daysAgo(30),
  };

  const aisha = {
    uid: "user-aisha",
    email: "aisha@sportify.app",
    displayName: "Aisha",
    role: "user",
    bio: "Football + cricket weekends.",
    favoriteTeams: ["Liverpool", "Pakistan"],
    passwordHash,
    createdAt: daysAgo(20),
  };

  const zoha = {
    uid: "user-zoha",
    email: "zoha@sportify.app",
    displayName: "Zoha",
    role: "user",
    bio: "NBA nights and El Clásico.",
    favoriteTeams: ["Real Madrid", "Golden State Warriors"],
    passwordHash,
    createdAt: daysAgo(18),
  };

  const host = {
    uid: "user-host",
    email: "host@sportify.app",
    displayName: "Match Host",
    role: "contentManager",
    bio: "I create the best watch parties.",
    favoriteTeams: ["Manchester City", "FC Barcelona"],
    passwordHash,
    createdAt: daysAgo(40),
  };

  const ali = {
    uid: "user-ali",
    email: "ali@sportify.app",
    displayName: "Ali",
    role: "user",
    bio: "Rival room warrior.",
    favoriteTeams: ["India", "Boston Celtics"],
    passwordHash,
    createdAt: daysAgo(12),
  };

  console.log("Seeding users…");
  await User.insertMany([demo, aisha, zoha, host, ali]);

  console.log("Seeding videos…");
  await Video.insertMany(
    videoDefs.map((v, i) => ({
      contentId: v.contentId,
      title: v.title,
      description: v.description,
      duration: 600 + i * 120,
      uploadDate: daysAgo(14 - i),
      uploaderId: host.uid,
      category: v.category,
      language: "en",
      tags: v.tags,
      teams: v.teams,
      thumbnailUrl: `https://img.youtube.com/vi/${v.youtubeId}/hqdefault.jpg`,
      averageRating: 4 + (i % 2) * 0.5,
      videoUrls: { youtube: `https://www.youtube.com/watch?v=${v.youtubeId}` },
      detailViews: 100 + i * 40,
      isFeatured: v.isFeatured,
    }))
  );

  const rooms = [
    {
      roomId: "room-pl-live",
      name: "Premier League Night",
      description: "Goals, banter, and live chat for PL fans.",
      roomType: "public",
      contentId: "pl-highlights-1",
      participants: [demo.uid, aisha.uid, host.uid, zoha.uid],
      createdAt: daysAgo(2),
      hostId: host.uid,
      privacySettings: {},
      roomCode: "",
      team1Name: "Arsenal",
      team2Name: "Liverpool",
      competitiveFeatures: {},
      averageRating: 4.5,
      totalRatings: 2,
    },
    {
      roomId: "room-clasico",
      name: "El Clásico Watch Party",
      description: "Madrid vs Barça — pick a side.",
      roomType: "rival",
      contentId: "el-clasico-1",
      participants: [demo.uid, zoha.uid, host.uid, ali.uid],
      createdAt: daysAgo(1),
      hostId: demo.uid,
      privacySettings: {},
      roomCode: "",
      team1Name: "Real Madrid",
      team2Name: "FC Barcelona",
      competitiveFeatures: { team1Score: 0, team2Score: 0 },
      averageRating: 5,
      totalRatings: 1,
    },
    {
      roomId: "room-asia-cup",
      name: "Asia Cup — Pak vs Ind",
      description: "T20 tension. Friends welcome.",
      roomType: "public",
      contentId: "pak-ind-1",
      participants: [aisha.uid, ali.uid, demo.uid],
      createdAt: daysAgo(3),
      hostId: aisha.uid,
      privacySettings: {},
      roomCode: "",
      team1Name: "Pakistan",
      team2Name: "India",
      competitiveFeatures: {},
      averageRating: 4,
      totalRatings: 1,
    },
    {
      roomId: "room-nba",
      name: "NBA Finals Hangout",
      description: "Lakers / Warriors vibes.",
      roomType: "public",
      contentId: "nba-finals-1",
      participants: [zoha.uid, ali.uid],
      createdAt: daysAgo(4),
      hostId: zoha.uid,
      privacySettings: {},
      roomCode: "",
      team1Name: "Los Angeles Lakers",
      team2Name: "Golden State Warriors",
      competitiveFeatures: {},
      averageRating: 0,
      totalRatings: 0,
    },
    {
      roomId: "room-private",
      name: "Squad Only Stream",
      description: "Private room for close friends.",
      roomType: "private",
      contentId: "tennis-final-1",
      participants: [demo.uid, aisha.uid],
      createdAt: daysAgo(5),
      hostId: demo.uid,
      privacySettings: { requireCode: true },
      roomCode: "SPORT1",
      team1Name: "",
      team2Name: "",
      competitiveFeatures: {},
      averageRating: 0,
      totalRatings: 0,
    },
  ];

  console.log("Seeding rooms…");
  await Room.insertMany(rooms);

  const messages = [
    {
      messageId: uuidv4(),
      roomId: "room-pl-live",
      senderId: host.uid,
      senderName: host.displayName,
      content: "Welcome to Premier League Night! Stream is up.",
      timestamp: daysAgo(2),
      messageType: "system",
    },
    {
      messageId: uuidv4(),
      roomId: "room-pl-live",
      senderId: demo.uid,
      senderName: demo.displayName,
      content: "Let's go Gunners 🔴⚪",
      timestamp: new Date(daysAgo(2).getTime() + 60_000),
      messageType: "chat",
    },
    {
      messageId: uuidv4(),
      roomId: "room-pl-live",
      senderId: aisha.uid,
      senderName: aisha.displayName,
      content: "YNWA — this is gonna be a banger.",
      timestamp: new Date(daysAgo(2).getTime() + 120_000),
      messageType: "chat",
    },
    {
      messageId: uuidv4(),
      roomId: "room-clasico",
      senderId: demo.uid,
      senderName: demo.displayName,
      content: "El Clásico room is live. Pick Madrid or Barça!",
      timestamp: daysAgo(1),
      messageType: "chat",
    },
    {
      messageId: uuidv4(),
      roomId: "room-clasico",
      senderId: zoha.uid,
      senderName: zoha.displayName,
      content: "Hala Madrid 👑",
      timestamp: new Date(daysAgo(1).getTime() + 45_000),
      messageType: "chat",
    },
    {
      messageId: uuidv4(),
      roomId: "room-asia-cup",
      senderId: aisha.uid,
      senderName: aisha.displayName,
      content: "Pakistan starting strong — chat away!",
      timestamp: daysAgo(3),
      messageType: "chat",
    },
    {
      messageId: uuidv4(),
      roomId: "room-asia-cup",
      senderId: ali.uid,
      senderName: ali.displayName,
      content: "India will bounce back. Watch.",
      timestamp: new Date(daysAgo(3).getTime() + 90_000),
      messageType: "chat",
    },
  ];

  console.log("Seeding messages…");
  await Message.insertMany(messages);

  console.log("Seeding friendships…");
  await Friendship.insertMany([
    {
      friendshipId: "friend-demo-aisha",
      user1Id: demo.uid,
      user2Id: aisha.uid,
      status: "accepted",
      createdAt: daysAgo(10),
    },
    {
      friendshipId: "friend-demo-zoha",
      user1Id: demo.uid,
      user2Id: zoha.uid,
      status: "accepted",
      createdAt: daysAgo(8),
    },
    {
      friendshipId: "friend-pending-ali",
      user1Id: ali.uid,
      user2Id: demo.uid,
      status: "pending",
      createdAt: daysAgo(1),
    },
    {
      friendshipId: "friend-aisha-zoha",
      user1Id: aisha.uid,
      user2Id: zoha.uid,
      status: "accepted",
      createdAt: daysAgo(6),
    },
  ]);

  console.log("Seeding ratings…");
  await Rating.insertMany([
    {
      roomId: "room-pl-live",
      userId: demo.uid,
      stars: 5,
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1),
    },
    {
      roomId: "room-pl-live",
      userId: aisha.uid,
      stars: 4,
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1),
    },
    {
      roomId: "room-clasico",
      userId: zoha.uid,
      stars: 5,
      createdAt: daysAgo(0),
      updatedAt: daysAgo(0),
    },
    {
      roomId: "room-asia-cup",
      userId: demo.uid,
      stars: 4,
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
    },
  ]);

  const counts = {};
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
    counts[name] = await mongoose.connection.db.collection(name).countDocuments();
  }

  console.log("\nSeed complete.\n");
  for (const [k, v] of Object.entries(counts)) {
    console.log(`  ${k.padEnd(14)} ${v}`);
  }
  console.log(`
Demo login (use this in the app):
  email:    demo@sportify.app
  password: ${DEMO_PASSWORD}

Other accounts (same password ${DEMO_PASSWORD}):
  aisha@sportify.app
  zoha@sportify.app
  host@sportify.app
  ali@sportify.app

Private room code: SPORT1
`);

  await mongoose.disconnect();
  process.exit(0);
}

main().catch(async (err) => {
  console.error("Seed failed:", err);
  try {
    await mongoose.disconnect();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
