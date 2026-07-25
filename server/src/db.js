import dns from "dns";
import mongoose from "mongoose";
import { config } from "./config.js";

// Windows / router DNS often fails mongodb+srv SRV lookups (querySrv EREFUSED).
// Prefer public resolvers for Atlas connections.
if (config.mongoUri.includes("mongodb+srv://")) {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

export async function connectDb() {
  mongoose.set("strictQuery", true);
  await mongoose.connect(config.mongoUri, { family: 4 });
  console.log("MongoDB connected");
}
