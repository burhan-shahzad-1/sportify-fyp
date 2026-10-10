import express from "express";
import http from "http";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { Server } from "socket.io";
import { config, isAllowedClientOrigin } from "./config.js";
import { connectDb } from "./db.js";
import { ensureOfficialLibrary } from "./ensureLibrary.js";
import { setupSocket } from "./socket.js";
import authRoutes from "./routes/auth.js";
import usersRoutes from "./routes/users.js";
import { createRoomsRouter } from "./routes/rooms.js";
import { createFriendsRouter } from "./routes/friends.js";
import contentRoutes from "./routes/content.js";
import { createAdminRouter } from "./routes/admin.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  await connectDb();
  await ensureOfficialLibrary();

  const app = express();
  const server = http.createServer(app);
  const corsOrigin = (origin, callback) => {
    if (isAllowedClientOrigin(origin)) callback(null, true);
    else callback(new Error("Origin not allowed"));
  };
  const io = new Server(server, {
    maxHttpBufferSize: 1e6,
    cors: { origin: corsOrigin, credentials: true },
  });

  app.use(cors({ origin: corsOrigin, credentials: true }));
  app.use(express.json({ limit: "2mb" }));
  app.use("/uploads", express.static(path.join(__dirname, "..", "uploads")));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "sportify-api" });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/users", usersRoutes);
  app.use("/api/rooms", createRoomsRouter(io));
  app.use("/api/friends", createFriendsRouter(io));
  app.use("/api", contentRoutes);
  app.use("/api/admin", createAdminRouter(io));

  app.use((err, _req, res, _next) => {
    console.error(err);
    const status = err.status || 500;
    res.status(status).json({
      error: err.message || "Internal server error",
    });
  });

  setupSocket(io);

  server.listen(config.port, () => {
    console.log(`Sportify API listening on http://localhost:${config.port}`);
  });
}

main().catch((err) => {
  console.error("Failed to start server", err);
  process.exit(1);
});
