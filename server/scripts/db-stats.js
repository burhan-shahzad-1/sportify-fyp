import mongoose from "mongoose";
import { config } from "../src/config.js";

const collections = [
  "users",
  "rooms",
  "messages",
  "ratings",
  "friendships",
  "videos",
  "teams",
  "sports",
];

async function main() {
  await mongoose.connect(config.mongoUri);
  const db = mongoose.connection.db;
  for (const name of collections) {
    let n = 0;
    try {
      n = await db.collection(name).countDocuments();
    } catch {
      n = 0;
    }
    console.log(`  ${name.padEnd(14)} ${n}`);
  }
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
