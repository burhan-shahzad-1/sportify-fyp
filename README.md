# Sportify — Live the game

A real-time sports social platform: create watch-party rooms, stream matches together, chat live, and manage your friends.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, React Router |
| Backend | Node.js, Express |
| Database | MongoDB (Atlas or local) via Mongoose |
| Realtime | Socket.io |
| Auth | JWT (email/password) + Google OAuth |
| Live video | MediaMTX (RTMP ingest → HLS playback), OBS Studio |

This is the web rewrite of the original Flutter/Firebase app. Data now lives in MongoDB (`users`, `rooms`, `messages`, `ratings`, `friendships`, `videos`, `teams`, `sports`).

## Features

- **Auth** — email/password sign-up & sign-in (JWT), Google sign-in, change password
- **Lobby** — featured public rooms, favorite-teams sidebar, browse teams by sport
- **Rooms** — create public / private / rival rooms, search & filter, host edit/delete
- **Private rooms** — 6-character access codes; host can copy/share the code
- **Watch party** — YouTube embed **or** live HLS from OBS (RTMP → MediaMTX)
- **Live chat** — Socket.io chat with emoji picker
- **Webcam** — share your camera in a room (WebRTC, max 4 live cameras)
- **Ratings** — 1–5 star ratings on public rooms with live averages
- **Friends** — search users, send/accept/decline requests, remove friends
- **Profile** — display name, bio, favorite teams per sport

## How to run (local)

You need **Node.js**, **npm**, and **MongoDB** (local or [Atlas](https://www.mongodb.com/atlas)). For live OBS streaming you also need [OBS Studio](https://obsproject.com/). Docker is optional.

**Do not commit `.env` files.** Copy from the examples only.

### 1. Env files (once)

**Backend** — `server/.env` (copy from `server/.env.example`):

```
PORT=3001
MONGODB_URI=mongodb://127.0.0.1:27017/sportify
JWT_SECRET=change-me-to-a-long-random-string
JWT_EXPIRES_IN=7d
CLIENT_ORIGIN=http://localhost:5173
GOOGLE_CLIENT_ID=your-google-oauth-web-client-id.apps.googleusercontent.com
MEDIA_RTMP_URL=rtmp://localhost:1935/live
MEDIA_HLS_BASE_URL=http://localhost:8888/live
```

Use your Atlas URI in `MONGODB_URI` if you are not running MongoDB locally.

**Frontend** — repo root `.env` (copy from `.env.example`):

```
VITE_API_URL=http://localhost:3001
VITE_GOOGLE_CLIENT_ID=your-google-oauth-web-client-id.apps.googleusercontent.com
```

Use the **same** Google Web Client ID in both files. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), authorized JavaScript origin: `http://localhost:5173`. Add your Gmail under OAuth consent screen → Test users while the app is in Testing mode.

Email/password login works without Google.

### 2. Three terminals

Keep each process running. On Windows PowerShell, `copy` works instead of `cp`.

**Terminal A — API** (`http://localhost:3001`)

```bash
cd server
npm install
npm run dev
```

Wait for `MongoDB connected` and `Sportify API listening`. If you see `mongodb+srv DNS lookup failed; retrying…` then `MongoDB connected`, that is OK on some Windows networks.

**Terminal B — frontend** (`http://localhost:5173`)

```bash
npm install
npm run dev
```

Open **http://localhost:5173**.

Optional demo data:

```bash
npm run seed
```

**Terminal C — live ingest (only if you will use OBS / Go live rooms)**

Windows (no Docker):

```bash
npm run media:win
```

This downloads MediaMTX once and listens on **1935** (RTMP) and **8888** (HLS). Leave this terminal open.

Docker alternative (engine must show *Engine running*):

```bash
docker compose up mediamtx
```

### 3. Go live with OBS

1. In Sportify, create a room → **Go live (OBS)** (or Edit an existing room).
2. Copy **Server** and **Stream key** from the host-only OBS panel.
3. OBS → Settings → Stream → Service: **Custom** (not YouTube/Twitch).
4. Paste Server (`rtmp://localhost:1935/live`) and Stream key.
5. Add a source (webcam or your own video) → **Start Streaming**.
6. Viewers in the room see HLS (a few seconds delay is normal). Chat and webcams are separate.

YouTube library videos still work: pick **YouTube / library** when creating the room.

For a public demo, run MediaMTX on a VPS and set `MEDIA_RTMP_URL` / `MEDIA_HLS_BASE_URL` to that host. Open firewall ports **1935** and **8888**.

## Optional: restore / migrate Firebase data

```bash
# 1. Download Firebase service account JSON → server/serviceAccountKey.json
# 2. From repo root:
npm run restore-data
```

Or manually:

1. Download a Firebase **service account** JSON → save as `server/serviceAccountKey.json` (gitignored).
2. Optional: export Auth users for password hashes:
   ```bash
   firebase auth:export server/firebase-auth-export.json --project sportify-65c85
   ```
3. Optional: copy Firebase Auth **password hash parameters** into `server/.env` (`FIREBASE_SCRYPT_*`) so migrated email users can still log in (hashes are upgraded to bcrypt on first successful login).
4. Run:
   ```bash
   cd server
   npm run migrate
   ```

Check counts: `npm run db:stats`

## Scripts

- `npm run dev` — Vite frontend
- `npm run dev:server` — Express API (from root)
- `npm run seed` — load demo sports, teams, rooms, users (for frontend work)
- `npm run media:win` — MediaMTX on Windows (no Docker)
- `npm run media` — MediaMTX via Docker
- `npm run restore-data` — Firebase → MongoDB restore helper
- `npm run build` — type-check + production build
- `npm run lint` — ESLint
- `cd server && npm run migrate` — Firestore → MongoDB migration

### Demo login (after `npm run seed`)

| Email | Password |
| --- | --- |
| `demo@sportify.app` | `demo1234` |

Same password for `aisha@sportify.app`, `zoha@sportify.app`, `host@sportify.app`, `ali@sportify.app`. Private room code: `SPORT1`.

## Project layout

```
sportify-fyp/
  src/                 # React frontend
  server/              # Express + MongoDB API
  scripts/start-mediamtx.ps1
  docker-compose.yml   # optional MediaMTX
  mediamtx.yml
  .env.example
  server/.env.example
```
