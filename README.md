# Sportify — Live the game

A real-time sports social platform: create watch-party rooms, stream matches together, chat live, and manage your friends — built with **React 19 + TypeScript + Vite** on top of **Firebase** (Auth + Firestore).

This is the web rewrite of the original Flutter app, using the same Firebase project (`sportify-65c85`) and the same Firestore collections (`users`, `rooms`, `rooms/{id}/messages`, `rooms/{id}/ratings`, `friendships`, `videos`, `teams`, `sports`), so existing data keeps working.

## Features

- **Auth** — email/password sign-up & sign-in, Google sign-in, change password
- **Lobby** — featured public rooms, favorite-teams sidebar, browse teams by sport
- **Rooms** — create public / private / rival rooms, search & filter, host edit/delete
- **Private rooms** — 6-character access codes; host can copy/share the code
- **Watch party** — YouTube stream embed per room
- **Live chat** — real-time Firestore-backed chat with emoji picker
- **Ratings** — 1–5 star ratings on public rooms with live averages
- **Friends** — search users, send/accept/decline requests, remove friends
- **Profile** — display name, bio, favorite teams per sport

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file (copy `.env.example`) and fill in your Firebase web API key from
   **Firebase Console → Project settings → General → Your apps → Web app**:
   ```
   VITE_FIREBASE_API_KEY=AIza...
   ```
   The remaining values default to the `sportify-65c85` project and only need overriding if you point at a different Firebase project.

3. Run the dev server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — start Vite dev server
- `npm run build` — type-check + production build
- `npm run lint` — ESLint
- `npm run preview` — preview the production build
