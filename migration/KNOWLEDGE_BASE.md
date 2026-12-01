# SyncFlow — Complete Project Knowledge Base

## December 1 implementation update

The remaining collaboration milestone has been implemented locally. Read [IMPLEMENTATION_GUIDE.md](IMPLEMENTATION_GUIDE.md) for the current features, Supabase schema, environment setup, file map, verification, and operating limits. The material below records the earlier Gemini state and roadmap.

Group calling, a pre-join lobby, room chat, participant counts, room-specific whiteboards, PostgreSQL/SQLite persistence, and JSON export are now present. Production verification is awaiting Supabase configuration and deployment.

---


**Repository:** `Anjaleenv/syncflow` (Branch: `main`)
**Live Frontend (Vercel):** `https://syncflow-red.vercel.app`
**Live Backend (Render):** `https://syncflow-r46h.onrender.com`
**Last Updated:** December 1, 2026

---

## 1. Project Overview
SyncFlow is a real-time collaborative whiteboard and video conferencing platform. It pairs a multi-user interactive drawing canvas with both a floating picture-in-picture meeting widget and dedicated full-screen WebRTC video conferencing rooms, complete with a scheduling hub, live meeting status tracking, and Google Calendar integration.

---

## 2. Monorepo Structure & Tech Stack

The codebase is organized as a two-part monorepo (`client/` and `server/`):

```text
syncflow/
├── client/                         # Next.js Frontend (Port 3001 in local dev)
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx            # Main Collaborative Whiteboard Canvas + MeetFloatingBar
│   │   │   ├── layout.tsx          # Root layout wrapped with ThemeProvider
│   │   │   ├── globals.css         # Tailwind CSS v4 styles & light/dark theme tokens
│   │   │   ├── meetings/
│   │   │   │   └── page.tsx        # Meeting Hub (Instant Meet, Scheduler, Status Badges, Google Calendar)
│   │   │   └── room/
│   │   │       └── [id]/
│   │   │           └── page.tsx    # Dedicated Full-Screen WebRTC Video Conference Room
│   │   ├── components/
│   │   │   ├── MeetFloatingBar.tsx # Floating PiP audio/video/screen-share overlay on canvas
│   │   │   ├── ThemeProvider.tsx   # next-themes provider wrapper
│   │   │   └── ThemeToggle.tsx     # Light/Dark mode toggle button
│   │   └── hooks/
│   │       └── useSocket.ts        # Shared Socket.io client connection hook
│   └── package.json
├── server/                         # NestJS Signaling & Canvas Server (Port 3000 in local dev)
│   ├── src/
│   │   ├── main.ts                 # Entry point (CORS enabled, binds 0.0.0.0:PORT)
│   │   ├── app.module.ts           # Root NestJS module
│   │   ├── app.controller.ts       # Health check endpoint (GET / -> "Hello World!")
│   │   ├── app.service.ts
│   │   └── board/
│   │       └── board.gateway.ts    # Socket.io Gateway for canvas sync & WebRTC signaling
│   └── package.json
└── migration/                      # Project Knowledge Base & Agent Handover Documentation
    ├── KNOWLEDGE_BASE.md
    └── HANDOVER.md
```

### Tech Stack Details
* **Frontend (`client/`):**
  * **Framework:** Next.js `16.3.8` (App Router, Turbopack) + React `19.2.8` + TypeScript
  * **Styling:** Tailwind CSS v4 (`@tailwindcss/postcss`), `clsx`, `tailwind-merge`
  * **Theming:** `next-themes` (`^0.4.6`)
  * **Icons, Export & Sound:** `lucide-react` (`^1.49.0`), `html-to-image` (`^1.11.13`), `uisfx` (`^0.4.0`)
  * **Real-Time Client:** `socket.io-client` (`^4.8.4`) + native browser WebRTC APIs (`RTCPeerConnection`, `getUserMedia`, `getDisplayMedia`)
* **Backend (`server/`):**
  * **Framework:** NestJS + TypeScript
  * **WebSockets:** `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io`

---

## 3. Completed Features & Development History

### A. Real-Time Collaborative Whiteboard (`/`)
* Multi-user real-time drawing and element synchronization over Socket.io.
* Element locking and unlocking (`element:lock`, `element:unlock`) to prevent concurrent edit conflicts.
* Connector creation and deletion (`connector:create`, `connector:delete`).
* Live reaction broadcasting (`reaction:send`).
* Embedded `MeetFloatingBar` component allowing users to join an audio/video call or share their screen without leaving the canvas.

### B. Meetings Hub & Scheduler (`/meetings`)
* **Instant Meet Launch:** Generates a random room slug (`meet-<7-char-id>`) and navigates directly to `/room/[id]`.
* **Meeting Scheduler Modal:** Creates scheduled meetings with a custom Title, Date, and Time, persisted in `localStorage` under `"syncflow_meetings"`.
* **Live Status Badges:** Evaluates meeting timestamps every 30 seconds and renders dynamic badges:
  * `Happening Now` (pulsing green badge during the 1-hour window from start time)
  * `Upcoming` (`Starts in Xm / Xh / In Xd` amber badge)
  * `Ended` (muted badge after the 1-hour window passes)
* **1-Click Google Calendar Integration:** Generates a pre-filled Google Calendar event template URL (`https://calendar.google.com/calendar/render?action=TEMPLATE...`) containing the meeting title, 1-hour duration block, and live SyncFlow room link.
* **Invite Link Sharing & Deletion:** One-click clipboard copy for `/room/[id]` invite URLs and scheduled meeting deletion.
* **Light/Dark Theme Support:** Full adaptive styling across all cards, badges, headers, and modals.

### C. Dedicated Video Conferencing Room (`/room/[id]`)
* Full-screen WebRTC video call room scoped by dynamic `[id]`.
* Peer-to-peer WebRTC signaling relayed through NestJS (`join-meet`, `leave-meet`, `signal-offer`, `signal-answer`, `signal-ice-candidate`, `toggle-video-status`).
* Local camera, microphone, and screen-sharing controls.

### D. Theme System
* Global light/dark mode switcher (`ThemeToggle.tsx` + `ThemeProvider.tsx`) integrated across `/meetings` and the application shell.

---

## 4. Socket.io Event Reference (`BoardGateway`)

### Whiteboard Events
* `element:lock` — Locks a canvas element when selected/dragged by a user.
* `element:unlock` — Releases element lock.
* `connector:create` — Broadcasts a newly drawn connector between elements.
* `connector:delete` — Broadcasts connector removal.
* `reaction:send` — Broadcasts live reactions across connected clients.

### WebRTC & Meeting Room Events
* `join-meet` — Registers a peer into a meeting room and notifies existing participants.
* `leave-meet` — Handles peer departure and cleanup.
* `signal-offer` — Relays WebRTC SDP offer to target peer.
* `signal-answer` — Relays WebRTC SDP answer back to caller.
* `signal-ice-candidate` — Relays ICE network candidates for NAT traversal.
* `toggle-video-status` — Broadcasts camera on/off mute state changes to peers.

---

## 5. Local Development & Production Infrastructure

### Local Development Configuration
* **NestJS Backend (`server/`):** Runs on **`http://localhost:3000`** (`npm run start:dev`).
* **Next.js Frontend (`client/`):** Locked to **`http://localhost:3001`** (`npm run dev` executes `next dev -p 3001` in `client/package.json`) to prevent port collisions with NestJS.
* **Environment Fallback:** Frontend Socket.io connections use `process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3000"`.

### Production Deployment
1. **Backend — Render Web Service (`https://syncflow-r46h.onrender.com`):**
   * **Root Directory:** `server`
   * **Build Command:** `npm install && npm run build`
   * **Start Command:** `npm run start:prod`
   * **Instance Plan:** Free tier ($0/month — spins down after ~15 minutes of inactivity; cold start takes ~50 seconds).
   * **Server Binding (`server/src/main.ts`):** Enables CORS (`origin: '*'`, `credentials: true`) and binds to `process.env.PORT ?? 3000` on `'0.0.0.0'`.
2. **Frontend — Vercel (`https://syncflow-red.vercel.app`):**
   * **Root Directory:** `client`
   * **Framework Preset:** Next.js
   * **Environment Variable:** `NEXT_PUBLIC_SOCKET_URL` = `https://syncflow-r46h.onrender.com`
