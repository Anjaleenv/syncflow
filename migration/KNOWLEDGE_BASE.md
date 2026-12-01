# SyncFlow — Complete Project Knowledge Base

**Repository:** `Anjaleenv/syncflow` (Branch: `main`)  
**Live Frontend (Vercel):** `https://syncflow-red.vercel.app`  
**Live Backend (Render):** `https://syncflow-r46h.onrender.com`  
**Last Updated:** December 1, 2026  

---

## 1. Project Overview
SyncFlow is a real-time collaborative whiteboard and video conferencing web application. It combines an infinite/interactive multi-user drawing canvas with both a floating picture-in-picture meeting widget and dedicated full-screen WebRTC video conferencing rooms, complete with meeting scheduling and Google Calendar integration.

---

## 2. Monorepo Architecture & Tech Stack

The project is structured as a two-part monorepo (`client/` and `server/`):

```text
syncflow/
├── client/                     # Next.js Frontend (Port 3001 in dev)
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx        # Main Collaborative Whiteboard Canvas + MeetFloatingBar
│   │   │   ├── layout.tsx      # Root layout wrapped with ThemeProvider
│   │   │   ├── globals.css     # Tailwind CSS v4 styles & dark/light theme tokens
│   │   │   ├── meetings/
│   │   │   │   └── page.tsx    # Meeting Hub (Instant Meet, Scheduler, Status Badges, Google Calendar)
│   │   │   └── room/
│   │   │       └── [id]/
│   │   │           └── page.tsx # Dedicated Full-Screen WebRTC Video Conference Room
│   │   ├── components/
│   │   │   ├── MeetFloatingBar.tsx # Floating PiP audio/video/screen-share overlay on canvas
│   │   │   ├── ThemeProvider.tsx   # next-themes provider wrapper
│   │   │   └── ThemeToggle.tsx     # Light/Dark mode toggle button
│   │   └── hooks/
│   │       └── useSocket.ts    # Shared Socket.io client connection hook
│   └── package.json
├── server/                     # NestJS Signaling & Canvas Server (Port 3000 in dev)
│   ├── src/
│   │   ├── main.ts             # Entry point (CORS enabled, binds 0.0.0.0:PORT)
│   │   ├── app.module.ts       # Root NestJS module
│   │   ├── app.controller.ts   # Health check endpoint (GET / -> "Hello World!")
│   │   ├── app.service.ts
│   │   └── board/
│   │       └── board.gateway.ts # Socket.io Gateway for canvas sync & WebRTC signaling
│   └── package.json
└── migration/                  # Project Knowledge Base & Agent Handover Docs


### Step 3: Populate `migration/HANDOVER.md`
Copy and paste the following handover brief into `migration/HANDOVER.md`:

```markdown
# SyncFlow — Agent Handover Document

**Project:** SyncFlow (Collaborative Whiteboard + WebRTC Video Conferencing)  
**Repository:** `Anjaleenv/syncflow` (`main` branch)  
**Production Frontend:** `https://syncflow-red.vercel.app`  
**Production Backend:** `https://syncflow-r46h.onrender.com`  

---

## 1. Current State & Recent Changes
1. **Production Deployment Completed:**
   * Backend deployed on Render (`https://syncflow-r46h.onrender.com`).
   * Frontend deployed on Vercel (`https://syncflow-red.vercel.app`) with `NEXT_PUBLIC_SOCKET_URL` pointing to Render.
2. **Local Dev Environment Stabilized:**
   * Fixed port collision between NestJS (`3000`) and Next.js (`3001`) by updating `client/package.json` `"dev"` script to `"next dev -p 3001"`.
3. **Meetings Hub (`/meetings`) Upgraded:**
   * Updated `client/src/app/meetings/page.tsx` with full light/dark theme support (`ThemeToggle`), live status badges (`Happening Now`, `Starts in ...`, `Ended`), and 1-click **Add to Google Calendar** buttons.

---

## 2. Immediate Pending Tasks & Roadmap (Priority Order)

### Priority 1: Verify & Commit Unpushed Local Edits
* **Files modified locally that need verification & git push:**
  1. `server/src/main.ts` — Ensure `app.enableCors({ origin: '*', credentials: true })` and `await app.listen(process.env.PORT ?? 3000, '0.0.0.0');` are saved and pushed so Render auto-deploys them.
  2. `client/src/app/meetings/page.tsx` — Commit the newly updated file with Google Calendar links and status badges.
  3. `client/package.json` — Commit `"dev": "next dev -p 3001"`.
  4. Audit `client/src/hooks/useSocket.ts`, `client/src/components/MeetFloatingBar.tsx`, and `client/src/app/room/[id]/page.tsx` to verify zero hardcoded `"http://localhost:3000"` URLs remain without `process.env.NEXT_PUBLIC_SOCKET_URL` fallback.

### Priority 2: Milestone 2 — In-Meeting Text Chat & Participant Counter (`/room/[id]`)
* **Backend (`server/src/board/board.gateway.ts`):**
  * Add Socket.io handlers for `chat:message` (broadcasting sender name, text, timestamp to the room) and room participant tracking (emitting `room:participants` count/list on `join-meet`, `leave-meet`, and `handleDisconnect`).
* **Frontend (`client/src/app/room/[id]/page.tsx`):**
  * Build a collapsible in-meeting chat drawer/sidebar with unread message badge.
  * Display live participant counter badge in the room header.

### Priority 3: Milestone 2B — Multi-Peer Mesh & Pre-Join Lobby
* Add a pre-join lobby screen on `/room/[id]` allowing users to set their display name and preview/toggle mic & camera before entering the call.
* Extend WebRTC peer connection management from 1-on-1 to multi-peer (`Map<peerId, RTCPeerConnection>`) with responsive video grid layout.

### Priority 4: Milestone 3 — Backend Persistence & Room-Scoped Whiteboards
* **Room-Scoped Canvas:** Scope whiteboard state and Socket.io rooms by `?room=<id>` (or `/board/[id]`) so different meetings don't share a single global canvas.
* **Database Integration:** Replace `localStorage` meeting storage with a PostgreSQL (Supabase) or MongoDB backend in NestJS so scheduled meetings persist across devices and browsers.
* **Canvas Export & Live Cursors:** Wire up `html-to-image` for PNG/JSON board export and broadcast real-time cursor coordinates + user labels.

---

## 3. Critical Rules & Gotchas for the Next Agent
1. **Port Separation:** Always run NestJS on port `3000` and Next.js on port `3001` locally. Never run Next.js on `3000` while NestJS is active, or Turbopack HMR (`ws://localhost:3000/_next/hmr`) will fail against the NestJS server.
2. **Render Free-Tier Cold Starts:** The Render backend (`https://syncflow-r46h.onrender.com`) spins down after 15 minutes of inactivity. When testing production on Vercel, hit the Render URL first or allow ~50 seconds for initial WebSocket handshake.
3. **CORS on Both HTTP & WebSockets:** Both `main.ts` (`app.enableCors`) and `@WebSocketGateway({ cors: { origin: '*' } })` in `board.gateway.ts` must keep CORS open for `https://syncflow-red.vercel.app`.
4. **No Database Yet:** Currently, scheduled meetings live exclusively in browser `localStorage` (`syncflow_meetings`) and whiteboard state lives in-memory on the NestJS server.