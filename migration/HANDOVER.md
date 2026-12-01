# SyncFlow — Agent Handover Document

## December 1 implementation update

The remaining collaboration milestone has been implemented locally. Read [IMPLEMENTATION_GUIDE.md](IMPLEMENTATION_GUIDE.md) for the current features, Supabase schema, environment setup, file map, verification, and operating limits. The material below records the earlier Gemini state and roadmap.

Group calling, a pre-join lobby, room chat, participant counts, room-specific whiteboards, PostgreSQL/SQLite persistence, and JSON export are now present. Production verification is awaiting Supabase configuration and deployment.

---


**Project:** SyncFlow (Real-Time Collaborative Whiteboard + WebRTC Video Conferencing)
**Repository:** `Anjaleenv/syncflow` (`main` branch)
**Production Frontend:** `https://syncflow-red.vercel.app`
**Production Backend:** `https://syncflow-r46h.onrender.com`
**Handover Date:** December 1, 2026

---

## 1. Current State & What Was Just Completed
1. **Production Deployment Live:**
   * NestJS WebSocket/signaling server is live on Render at `https://syncflow-r46h.onrender.com`.
   * Next.js client is live on Vercel at `https://syncflow-red.vercel.app` with `NEXT_PUBLIC_SOCKET_URL` configured.
2. **Local Dev Environment Fixed:**
   * Resolved port collision where Next.js Turbopack HMR (`ws://localhost:3000/_next/hmr`) collided with NestJS on port `3000`.
   * Locked `client/package.json` `"dev"` script to `"next dev -p 3001"` so NestJS always runs on `3000` and Next.js runs on `3001`.
3. **Meetings Hub (`/meetings`) Upgraded:**
   * Updated `client/src/app/meetings/page.tsx` with full light/dark theme support (`ThemeToggle`), live status badges (`Happening Now`, `Starts in ...`, `Ended`), and 1-click **Add to Google Calendar** links.

---

## 2. Prioritized Roadmap & Pending Tasks

### Priority 1: Verify & Push Local Changes to GitHub
* Inspect and commit any unpushed local modifications so Render and Vercel stay in sync with local state:
  1. `server/src/main.ts` — Confirm `app.enableCors({ origin: '*', credentials: true })` and `await app.listen(process.env.PORT ?? 3000, '0.0.0.0');` are saved and pushed.
  2. `client/src/app/meetings/page.tsx` — Commit the updated Meetings Hub UI with status badges and Google Calendar integration.
  3. `client/package.json` — Commit `"dev": "next dev -p 3001"`.
  4. Audit `client/src/hooks/useSocket.ts`, `client/src/components/MeetFloatingBar.tsx`, and `client/src/app/room/[id]/page.tsx` to ensure all Socket.io connections use `process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3000"` with no hardcoded localhost strings.

### Priority 2: Milestone 2 — In-Meeting Text Chat & Live Participant Counter (`/room/[id]`)
* **Backend (`server/src/board/board.gateway.ts`):**
  * Add Socket.io event handler `chat:message` to broadcast `{ id, sender, text, timestamp }` to all peers in a meeting room.
  * Track active participants per room on `join-meet`, `leave-meet`, and `handleDisconnect`, emitting `room:participants` updates to the room.
* **Frontend (`client/src/app/room/[id]/page.tsx`):**
  * Add a collapsible slide-out text chat drawer with unread message counter badge.
  * Add a live participant counter pill in the meeting room header.

### Priority 3: Milestone 2B — Multi-Peer Mesh & Pre-Join Lobby
* Add a pre-join lobby screen on `/room/[id]` allowing users to enter their display name and test/toggle mic & camera before joining.
* Upgrade WebRTC peer connection management from 1-on-1 to multi-peer (`Map<peerId, RTCPeerConnection>`) with a responsive participant video grid.

### Priority 4: Milestone 3 — Database Persistence & Room-Scoped Canvases
* **Room-Scoped Whiteboards:** Isolate whiteboard canvas state and Socket.io rooms by `?room=<id>` (or `/board/[id]`) so separate meetings do not share a single global board.
* **Database Persistence:** Replace `localStorage` meeting storage with PostgreSQL (Supabase) or MongoDB in NestJS so scheduled meetings persist across devices and browsers.
* **Canvas Export & Live Cursors:** Wire up `html-to-image` for PNG/JSON board export and broadcast real-time cursor positions with user labels.

---

## 3. Critical Rules & Environment Gotchas
1. **Strict Port Separation:** Always run NestJS on port `3000` and Next.js on port `3001` locally. Never start Next.js on port `3000` while NestJS is running.
2. **Render Free-Tier Cold Starts:** The Render backend spins down after 15 minutes of inactivity. When testing production on Vercel, wake `https://syncflow-r46h.onrender.com` or allow ~50 seconds for the initial Socket.io connection.
3. **CORS Configuration:** Both `server/src/main.ts` (`app.enableCors`) and `@WebSocketGateway({ cors: { origin: '*' } })` in `board.gateway.ts` must keep CORS open for `https://syncflow-red.vercel.app`.
4. **Current Storage Limitations:** Scheduled meetings are stored in browser `localStorage` (`syncflow_meetings`) and whiteboard state is held in-memory on the NestJS server.
