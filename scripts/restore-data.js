/**
 * Restore Sportify data from Firebase (Firestore + Auth) into MongoDB.
 * Run from repo root: npm run restore-data
 */
import { spawnSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const serverDir = path.join(root, "server");
const keyPath = path.join(serverDir, "serviceAccountKey.json");
const authExportPath = path.join(serverDir, "firebase-auth-export.json");

function fail(msg) {
  console.error("\n" + msg + "\n");
  process.exit(1);
}

function ok(label) {
  console.log(`  ✓ ${label}`);
}

console.log("\nSportify — restore old Firebase data into MongoDB\n");

if (!fs.existsSync(path.join(serverDir, "node_modules"))) {
  console.log("Installing server dependencies…");
  const install = spawnSync("npm", ["install"], { cwd: serverDir, stdio: "inherit", shell: true });
  if (install.status !== 0) fail("server npm install failed");
}

if (!fs.existsSync(path.join(serverDir, ".env"))) {
  fail(
    "Missing server/.env — copy server/.env.example to server/.env and set MONGODB_URI."
  );
}

if (!fs.existsSync(keyPath)) {
  fail(
    `Missing Firebase Admin key: server/serviceAccountKey.json

Your old accounts, rooms, teams, and messages are still in Firebase project "sportify-65c85".
Download a service account JSON and save it as:

  sportify-fyp/server/serviceAccountKey.json

Steps:
  1. Open https://console.firebase.google.com/project/sportify-65c85/settings/serviceaccounts/adminsdk
  2. Click "Generate new private key" → save the JSON file
  3. Rename/move it to server/serviceAccountKey.json (do NOT commit to git)
  4. Run again: npm run restore-data

Optional (keep old email passwords after migration):
  firebase login
  firebase auth:export server/firebase-auth-export.json --project sportify-65c85
  Copy Firebase Auth password hash parameters into server/.env (FIREBASE_SCRYPT_*)
`
  );
}

ok("serviceAccountKey.json found");

if (!fs.existsSync(authExportPath)) {
  console.log(
    "  ℹ firebase-auth-export.json not found — Google accounts still migrate; email passwords need export + FIREBASE_SCRYPT_*"
  );
} else {
  ok("firebase-auth-export.json found");
}

console.log("\nRunning Firestore → MongoDB migration…\n");
const migrate = spawnSync("npm", ["run", "migrate"], { cwd: serverDir, stdio: "inherit", shell: true });
if (migrate.status !== 0) fail("Migration failed. Fix errors above and retry.");

console.log("\nDatabase counts after migration:\n");
const stats = spawnSync("node", ["scripts/db-stats.js"], { cwd: serverDir, stdio: "inherit", shell: true });
if (stats.status !== 0) {
  console.log("(Could not print stats — migration may still have succeeded.)");
}

console.log(`
Done. Start the app:

  Terminal 1: npm run dev:server
  Terminal 2: npm run dev

Sign in with your OLD email/Google account (same as the Flutter app).
`);
