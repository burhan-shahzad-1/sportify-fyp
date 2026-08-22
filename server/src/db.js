import dns from "dns";
import { execFile } from "child_process";
import { promisify } from "util";
import mongoose from "mongoose";
import { config } from "./config.js";

const resolveSrv = promisify(dns.resolveSrv);
const execFileAsync = promisify(execFile);

function isDnsError(err) {
  const code = String(err?.code || "");
  const msg = String(err?.message || "");
  return (
    code === "ETIMEOUT" ||
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND" ||
    code === "EREFUSED" ||
    /querySrv|queryTxt/i.test(code) ||
    /querySrv|queryTxt/i.test(msg)
  );
}

function parseSrvUri(uri) {
  const withoutProtocol = uri.slice("mongodb+srv://".length);
  const at = withoutProtocol.lastIndexOf("@");
  const userinfo = at >= 0 ? withoutProtocol.slice(0, at) : "";
  const rest = at >= 0 ? withoutProtocol.slice(at + 1) : withoutProtocol;
  const slash = rest.indexOf("/");
  const hostPart = slash >= 0 ? rest.slice(0, slash) : rest;
  const pathAndQuery = slash >= 0 ? rest.slice(slash) : "/";
  const hostname = hostPart.split(":")[0];
  const qIndex = pathAndQuery.indexOf("?");
  const dbPath = qIndex >= 0 ? pathAndQuery.slice(0, qIndex) : pathAndQuery;
  const search = qIndex >= 0 ? pathAndQuery.slice(qIndex + 1) : "";
  return { userinfo, hostname, dbPath, search };
}

function parseNslookupSrv(stdout) {
  const records = [];
  const blocks = stdout.split(/SRV service location:/i).slice(1);
  for (const block of blocks) {
    const port = Number(/port\s*=\s*(\d+)/i.exec(block)?.[1] || 27017);
    const name = /svr hostname\s*=\s*(\S+)/i.exec(block)?.[1];
    if (name) records.push({ name: name.replace(/\.$/, ""), port });
  }
  return records;
}

async function resolveSrvRecords(hostname) {
  try {
    return await resolveSrv(`_mongodb._tcp.${hostname}`);
  } catch {
    const { stdout } = await execFileAsync(
      "nslookup",
      ["-type=SRV", `_mongodb._tcp.${hostname}`],
      { timeout: 15000, windowsHide: true }
    );
    const records = parseNslookupSrv(String(stdout));
    if (!records.length) {
      throw new Error(`No SRV records for ${hostname}`);
    }
    return records;
  }
}

async function toStandardMongoUri(srvUri) {
  const { userinfo, hostname, dbPath, search } = parseSrvUri(srvUri);
  const records = await resolveSrvRecords(hostname);
  const hosts = records.map((r) => `${r.name}:${r.port || 27017}`).join(",");
  const params = new URLSearchParams(search);
  params.set("tls", "true");
  if (!params.has("authSource")) params.set("authSource", "admin");
  params.delete("ssl");
  const auth = userinfo ? `${userinfo}@` : "";
  return `mongodb://${auth}${hosts}${dbPath}?${params.toString()}`;
}

export async function connectDb() {
  mongoose.set("strictQuery", true);
  const opts = { family: 4, serverSelectionTimeoutMS: 20000 };

  // Keep using the original mongodb+srv URI from .env.
  // If Windows DNS blocks Node's SRV lookup, resolve the same Atlas hosts and retry.
  try {
    await mongoose.connect(config.mongoUri, opts);
  } catch (err) {
    if (!config.mongoUri.includes("mongodb+srv://") || !isDnsError(err)) {
      throw err;
    }
    console.warn(
      "mongodb+srv DNS lookup failed; retrying with resolved Atlas hosts"
    );
    const fallbackUri = await toStandardMongoUri(config.mongoUri);
    await mongoose.connect(fallbackUri, opts);
  }
  console.log("MongoDB connected");
}
