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

This is the web rewrite of the original Flutter/Firebase app. Data now lives in MongoDB (`users`, `rooms`, `messages`, `ratings`, `friendships`, `videos`, `teams`, `sports`).

## Features

- **Auth** — email/password sign-up & sign-in (JWT), Google sign-in, change password
- **Lobby** — featured public rooms, favorite-teams sidebar, browse teams by sport
- **Rooms** — create public / private / rival rooms, search & filter, host edit/delete
- **Private rooms** — 6-character access codes; host can copy/share the code
- **Watch party** — YouTube stream embed per room
- **Live chat** — Socket.io chat with emoji picker
- **Ratings** — 1–5 star ratings on public rooms with live averages
- **Friends** — search users, send/accept/decline requests, remove friends
- **Profile** — display name, bio, favorite teams per sport

## Setup

**Do not commit `.env` files.** Copy from the examples only; real secrets stay on your machine.

### 1. MongoDB

Use a local MongoDB instance or [MongoDB Atlas](https://www.mongodb.com/atlas). Put the connection string in `server/.env` as `MONGODB_URI`.

### 2. Backend API

```bash
cd server
cp .env.example .env   # then edit MONGODB_URI, JWT_SECRET, GOOGLE_CLIENT_ID
npm install
npm run dev            # http://localhost:3001
```

### 3. Frontend

```bash
# from repo root
cp .env.example .env   # set VITE_API_URL and VITE_GOOGLE_CLIENT_ID
npm install
npm run dev            # http://localhost:5173
```

Set the **same** Google OAuth Web Client ID in:

- `VITE_GOOGLE_CLIENT_ID` (root `.env`)
- `GOOGLE_CLIENT_ID` (`server/.env`)

Create the OAuth client in [Google Cloud Console](https://console.cloud.google.com/apis/credentials) (Authorized JavaScript origins: `http://localhost:5173`). Add your Gmail under OAuth consent screen → Test users while the app is in Testing mode.

### 4. Restore old Firebase data (Flutter app → this web app)

```bash
# 1. Download Firebase service account JSON → server/serviceAccountKey.json
#    (Firebase Console → sportify-65c85 → Project settings → Service accounts)
# 2. From repo root:
npm run restore-data
```

Optional for **email/password** accounts from Firebase:

```bash
firebase login
firebase auth:export server/firebase-auth-export.json --project sportify-65c85
# Set FIREBASE_SCRYPT_* in server/.env from Firebase Auth password hash parameters
npm run restore-data
```

Check counts: `npm run db:stats`

### 5. Migrate existing Firebase data (optional, manual)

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

## Scripts

- `npm run dev` — Vite frontend
- `npm run dev:server` — Express API (from root)
- `npm run seed` — load demo sports, teams, rooms, users (for frontend work)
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
  src/           # React frontend
  server/        # Express + MongoDB API
  .env.example   # frontend env template (safe to commit)
  server/.env.example
```
