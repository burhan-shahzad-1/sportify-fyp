import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });

function clientOrigins(primary) {
  const origins = new Set([primary]);
  try {
    const url = new URL(primary);
    if (url.hostname === "localhost") url.hostname = "127.0.0.1";
    else if (url.hostname === "127.0.0.1") url.hostname = "localhost";
    origins.add(url.origin);
  } catch {
    origins.add("http://localhost:5173");
    origins.add("http://127.0.0.1:5173");
  }
  return [...origins];
}

export const config = {
  port: Number(process.env.PORT) || 3001,
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/sportify",
  jwtSecret: process.env.JWT_SECRET || "dev-secret-change-me",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  clientOrigins: clientOrigins(process.env.CLIENT_ORIGIN || "http://localhost:5173"),
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  mediaRtmpUrl: (process.env.MEDIA_RTMP_URL || "rtmp://localhost:1935/live").replace(
    /\/$/,
    ""
  ),
  mediaHlsBaseUrl: (process.env.MEDIA_HLS_BASE_URL || "http://localhost:8888/live").replace(
    /\/$/,
    ""
  ),
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || "sportify-65c85",
  firebaseScrypt: {
    signerKey: process.env.FIREBASE_SCRYPT_SIGNER_KEY || "",
    saltSeparator: process.env.FIREBASE_SCRYPT_SALT_SEPARATOR || "Bw==",
    rounds: Number(process.env.FIREBASE_SCRYPT_ROUNDS) || 8,
    memCost: Number(process.env.FIREBASE_SCRYPT_MEM_COST) || 14,
  },
};

function isLocalOrTunnelOrigin(origin) {
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    const host = url.hostname;
    if (host === "localhost" || host === "127.0.0.1") return true;
    if (host.endsWith(".trycloudflare.com")) return true;
    if (/^10\.\d+\.\d+\.\d+$/.test(host)) return true;
    if (/^192\.168\.\d+\.\d+$/.test(host)) return true;
    if (/^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(host)) return true;
  } catch {
    return false;
  }
  return false;
}

export function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (isLocalOrTunnelOrigin(origin)) return true;
  const allowed = String(config.clientOrigin)
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  allowed.push("https://sportify-fyp-ten.vercel.app");
  if (allowed.includes("*") || allowed.includes(origin)) return true;

  let hostname = "";
  try {
    hostname = new URL(origin).hostname;
  } catch {
    return false;
  }

  return allowed.some((entry) => {
    if (!entry.startsWith(".")) return false;
    const suffix = entry.slice(1);
    return (
      hostname === suffix ||
      hostname.endsWith(`.${suffix}`) ||
      hostname.endsWith(`-${suffix}`)
    );
  });
}
