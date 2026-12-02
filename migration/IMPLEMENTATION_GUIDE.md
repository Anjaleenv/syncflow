# SyncFlow implementation guide

Updated December 1, 2026.

## What you can do now

| Feature | How to use it | What changed |
| --- | --- | --- |
| Landing page | Open `/` | Choose a whiteboard, start or join a meeting, or open the scheduler |
| Pre-join lobby | Open a meeting link, enter your name, check the preview, and choose your mic/camera settings before joining | Media preview and permission handling happen before you enter the call |
| Group video calls | Share the room invite with several people | Each participant maintains a separate WebRTC connection to every other participant |
| Meeting chat | Open Chat in the call controls | Messages include the sender and time, with an unread badge while chat is closed |
| Participant count | Look beside the invite button | The server sends the current roster after joins, departures, status changes, and disconnections |
| Screen sharing | Choose Share screen, then select a browser-provided source | Your screen replaces your video track for every connected peer. Stop sharing restores your camera |
| Separate boards | Open Whiteboard from a meeting | The board opens at `/board?room=MEETING_ID`, so the meeting and board use matching IDs |
| Floating meetings | Choose Join board meeting on a canvas | The floating widget uses the same lobby, group calling, and chat implementation as the full meeting page |
| Saved meetings | Schedule a meeting in `/meetings` | Meetings are saved through the backend and available to other browsers using that backend |
| Saved boards | Draw on a board, then reopen its URL | Board elements and connectors are saved to the database |
| JSON export | Choose JSON on the board toolbar | Downloads the room ID, export timestamp, elements, and connectors |
| PNG export and cursors | Use the existing PNG toolbar control or move your pointer | These existing features were retained |

## Landing page navigation

The homepage `/` introduces SyncFlow and provides links to the whiteboard at `/board`, the meetings hub at `/meetings`, and the scheduler at `/meetings?schedule=1`. Start a meeting creates a new room and opens its lobby. The invite form accepts a meeting URL or a room ID and opens that room's lobby.

The whiteboard and meetings hub include a route back to the homepage. Existing links such as `/?room=MEETING_ID` redirect to `/board?room=MEETING_ID`. The page supports light and dark themes, keyboard navigation, and mobile layouts. Its workspace illustration is an example of the app's tools. The landing design uses an edge-to-edge layout with blue accents, soft shadows, circular feature shortcuts, and an expandable FAQ. The circular shortcuts open existing board, meeting, and scheduling destinations. The hero fades gently into view, and circular shortcuts float at staggered speeds. Floating pauses on hover or keyboard focus. The example board also draws a connector, moves an illustrative collaborator cursor, and introduces its notes in sequence. Buttons lift slightly on hover and press down on click. These animations respect the system’s reduced-motion preference. Dark mode uses the whiteboard’s `#121214` background, neutral charcoal surfaces, and emerald accents.

## Social sharing preview

The app includes a 1200 × 630 PNG sharing card at `/opengraph-image`. Its design uses a light background, blue accents, and a whiteboard illustration, matching the landing page's light theme. `client/src/app/opengraph-image.tsx` generates it at build time using Next.js ImageResponse. The root layout supplies Open Graph and Twitter large-image metadata for shared links.

`NEXT_PUBLIC_SITE_URL` selects the public origin for absolute preview-image URLs and defaults to `https://syncflow-space.vercel.app`. Update it when moving to a custom domain. The metadata and the hostname printed on the image share `client/src/lib/site.ts`. If Vercel already has `NEXT_PUBLIC_SITE_URL` configured, set it to the current public domain and redeploy. Social platforms can cache existing previews, so changes may require re-scraping the URL through the platform's sharing debugger after deployment.

## Meeting behavior

The lobby requests a camera and microphone preview. If the camera is unavailable, it tries microphone-only access. If both are unavailable, you can still join, receive other participants' media, and use chat. The camera and microphone buttons can request access again.

Display names are limited to 80 characters. Chat messages are limited to 2,000 characters. The server supplies the chat sender identity from the joined participant, so a chat payload cannot select another sender name.

The latest 100 chat messages are kept in memory for an active room. A new participant receives that history. History is cleared when the last participant leaves and after a server restart.

Leaving a call closes peer connections, stops your camera, microphone, and screen tracks, and updates the roster. Closing a tab or losing the socket also removes the participant. A reconnecting client rejoins and rebuilds its peer connections.

The server separates board Socket.IO rooms from meeting Socket.IO rooms. Leaving a meeting leaves its meeting room while the canvas connection continues independently.

The full meeting page opens its whiteboard in another tab so the call continues. The standalone board `/board` uses the existing `main-room` board and meeting. Room IDs accept letters, digits, underscores, and hyphens, up to 100 characters.

## Where the code lives

| File | Responsibility |
| --- | --- |
| `client/src/hooks/useMeeting.ts` | Media preview, peer connection map, signaling, ICE queues, reconnection, chat, media controls, and cleanup |
| `client/src/components/MeetingExperience.tsx` | Shared lobby, video grid, chat panel, unread count, and meeting controls |
| `client/src/components/MeetFloatingBar.tsx` | Opens the shared meeting interface over the canvas |
| `client/src/app/room/[id]/page.tsx` | Passes the route's meeting ID into the shared interface |
| `client/src/app/page.tsx` | Landing page entry and compatibility redirects for older board links |
| `client/src/components/LandingPage.tsx` | Landing page navigation, workspace preview, and invite form |
| `client/src/app/board/page.tsx` | Room-specific canvas and PNG/JSON downloads |
| `client/src/app/meetings/page.tsx` | Scheduler, legacy meeting migration, shared meeting list, status badges, and calendar links |
| `client/src/hooks/useSocket.ts` | Board connection, reconnect, and initial room snapshot |
| `client/src/lib/config.ts` | Backend URL and optional TURN relay configuration |
| `server/src/board/board.gateway.ts` | Board synchronization, persistence queue, participant roster, chat, and scoped signaling |
| `server/src/storage.service.ts` | PostgreSQL or local SQLite persistence and meeting validation |
| `server/src/meetings.controller.ts` | Meeting HTTP endpoints |
| `server/sql/schema.sql` | Exact Supabase PostgreSQL schema |
| `server/test/collaboration.e2e-spec.ts` | Real HTTP and Socket.IO integration tests |

## Database setup for Supabase

The implementation uses the `pg` driver and parameterized SQL. The schema is also created automatically at server startup when `DATABASE_URL` is configured. You can run `server/sql/schema.sql` in the Supabase SQL editor first.

```sql
CREATE TABLE IF NOT EXISTS public.syncflow_records (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (kind, id)
);
ALTER TABLE public.syncflow_records ENABLE ROW LEVEL SECURITY;
```

| Record kind | Record ID | JSON stored in `data` |
| --- | --- | --- |
| `meeting` | Meeting ID | `id`, `title`, `date`, `time`, `createdAt`, and optional `startsAt` |
| `board` | Board room ID | Arrays of `elements` and `connectors` |

`data` is JSON serialized into a TEXT column. The composite primary key prevents duplicate legacy meeting imports. Board saves replace the snapshot for that room. Writes for a room run in order and coalesce changes received while a write is in flight. Graceful shutdown waits for pending writes.

Row Level Security is enabled with no browser policies. The backend uses the privileged database connection from Render. The Supabase browser client and public API keys are unnecessary for this implementation.

### Render settings

1. Create your Supabase project and open its Connect dialog.
2. Copy the Session pooler connection string on port 5432. This supports IPv4 connections for a persistent backend. Copy the actual host and username from the dialog.
3. Replace the password placeholder with your database password. Percent-encode reserved characters in the password.
4. Set `DATABASE_URL` in the Render backend environment. Enable TLS with `sslmode=verify-full` in the connection URL.
5. If your server requires the Supabase root certificate, download it from Supabase Database Settings and put its PEM content in Render's `DATABASE_SSL_CA` environment variable. Actual line breaks and escaped `\n` are supported. The application uses this certificate with certificate verification enabled.
6. Use Node 24. The backend package declares `>=24 <25`.
7. Keep the service root directory as `server`, the build command as `npm install && npm run build`, and the start command as `npm run start:prod`.
8. Set `NODE_ENV=production`. Render supplies `PORT`, and the server listens on `0.0.0.0`.

Example connection URL with placeholders only

```text
postgresql://postgres.PROJECT_REF:ENCODED_PASSWORD@POOLER_HOST:5432/postgres?sslmode=verify-full
```

When `DATABASE_URL` is configured, the server creates the table and enables RLS at startup. Its database role needs permission to create or alter this table. Without `DATABASE_URL`, the server uses SQLite at `SQLITE_PATH` or defaults to `data/syncflow.sqlite` relative to the server's working directory. On Render's free instance, meetings and boards stored in SQLite can be lost when the instance is replaced.

Supabase documents its connection modes, SSL, and password encoding in its [PostgreSQL connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres).

### Vercel settings

Use root directory `client` and the build command `npm run build`. The build script explicitly runs `next build --webpack`.

Set `NEXT_PUBLIC_SOCKET_URL=https://syncflow-r46h.onrender.com`. The browser uses this backend URL for Socket.IO. Same-origin `/api/auth/*`, `/api/workspaces/*` and `/api/meetings/*` requests are proxied by Next.js to `AUTH_SERVER_URL` if configured, otherwise to `NEXT_PUBLIC_SOCKET_URL`. Do not set either destination to localhost on Vercel. Rebuild after changing a `NEXT_PUBLIC_` value.

Optional TURN relay variables are `NEXT_PUBLIC_TURN_URL`, `NEXT_PUBLIC_TURN_USERNAME`, and `NEXT_PUBLIC_TURN_CREDENTIAL`. Multiple TURN URLs can be comma-separated. These values are browser-visible. A TURN service is needed for calls between networks that prevent direct peer connections. Credentials for a TURN provider have not been provisioned as part of this code change.

## Local development

Use Node 24 and install dependencies in both directories. The two terminal sessions are

```sh
cd server
npm install
npm run start:dev
```

```sh
cd client
npm install
npm run dev
```

The backend defaults to `http://localhost:3000`. The frontend development and production start scripts explicitly use `http://localhost:3001`. The frontend's default backend URL is `http://localhost:3000`.

With no `DATABASE_URL`, local development creates `server/data/syncflow.sqlite`. The data directory is ignored by Git. Set `SQLITE_PATH` to select another local database path.

Example environment files are supplied in both directories. Next.js reads `client/.env.local`. The NestJS startup reads process environment variables, so export server variables in your shell or set them through your process manager.

The old development prestart command that force-killed every process on port 3000 was removed. An occupied backend port now reports a normal port-in-use error.

## Existing browser meeting migration

On opening `/meetings`, the client reads the old `syncflow_meetings` localStorage key and uploads each meeting to the backend. The old key is removed only after every upload succeeds. Repeated imports keep one database row per meeting ID. If the backend is unavailable, the browser copy remains for retry.

New meetings store their start time as an ISO timestamp so other browsers can display their local time correctly. Older meetings are interpreted in the timezone of the browser performing the migration. Meeting status badges and Google Calendar links continue to use a one-hour scheduled duration.

The shared list refreshes every 30 seconds. Create and delete operations update the current browser immediately after the API succeeds.

## API and socket events

| Endpoint or event | Purpose |
| --- | --- |
| `GET /` | Existing backend health response |
| `GET /meetings` | List shared scheduled meetings |
| `POST /meetings` | Create or idempotently import a meeting |
| `DELETE /meetings/:id` | Delete a scheduled meeting record |
| `room:join` / `room:init` | Join a board and receive its persisted elements and connectors |
| `join-meet` / `leave-meet` | Enter or leave a meeting |
| `room:participants` | Full current participant list, including camera and microphone status |
| `chat:message` | Send or receive a room chat message. Sending returns an acknowledgement |
| `chat:history` | Recent messages sent to a joining participant |
| `signal-offer`, `signal-answer`, `signal-ice-candidate` | Relay signaling to a participant in the same meeting |
| `toggle-video-status` | Update the sender's camera and microphone flags |
| `board:error` | Report a board load or persistence failure to the client |

Existing element, connector, cursor, rename, and reaction events remain in use. The gateway checks board membership before handling their payloads. Signaling targets must be in the caller's current meeting.

## Verification

### Frontend checks

The frontend TypeScript check and ESLint pass. The production Webpack build passes for `/`, `/board`, `/meetings`, and `/room/[id]`. Webpack is now explicit in the build script because Turbopack's worker could not bind its port in the local execution environment.

### Backend checks

The backend build, lint, and original unit test pass. The four end-to-end tests pass against local SQLite and against an isolated PostgreSQL 18 instance through `pg`.

The tests cover duplicate meeting imports, invalid meeting rejection, listing and deletion, persistence after restart, element movement, connector cleanup, room isolation, unauthorized cross-room mutations and signaling, three-person rosters, server-assigned chat sender names, explicit leave, and unexpected disconnect.

To repeat the backend checks

```sh
cd server
npm run lint
npm run build
npm test
npm run test:e2e
```

The collaboration suite uses an isolated temporary SQLite file by default. To run it against a disposable PostgreSQL database, set `SYNCFLOW_TEST_DATABASE_URL` before `npm run test:e2e`. That test database's `syncflow_records` rows are cleared at the start of each collaboration test.

### Browser checks

Three headless Chrome pages with simulated camera and microphone devices received video from all peers. Browser tests checked automatic reconnection and restored peer video, chat delivery, unread counts, microphone/camera controls, screen-share start and stop, participant removal after tab closure and leaving, JSON export, board reload, and joining the full meeting from its floating board widget. They also checked legacy browser meeting migration, scheduling, calendar links, reload persistence, the mobile meetings layout, joining without media permissions, and enabling the camera afterwards. These checks produced no browser JavaScript errors.

The landing page also passed desktop/mobile and light/dark browser checks, whiteboard and scheduler navigation, invite validation, instant meeting creation, and compatibility redirects for old room links.

### Production checks

Supabase connectivity, deployed cross-device persistence, and calls between physical devices remain pending configuration of Render's `DATABASE_URL` and deployment of this change. The local browser checks use simulated devices on one machine. TURN credentials remain an infrastructure setup step.

## Current operating limits

The app uses an open shared meeting list and room links. Anyone with access to the backend can list or delete scheduled meetings, and people with a room ID can join that room. Account login and ownership permissions require a separate feature.

The backend should run as one instance. Its live board cache, chat, participant roster, and Socket.IO membership are held in that process. Adding multiple backend replicas needs shared coordination and a Socket.IO adapter.

Group calls use a peer mesh. Each person sends media to every other person, so bandwidth and CPU usage grow with group size. A media server would be a separate architecture change for larger meetings.

A board save failure is shown on the canvas. Export a backup if it occurs. Offline canvas edits are temporary until they can be sent successfully. A sudden process termination can interrupt an in-flight database write.

Database persistence saves meetings, elements, and connectors. Live cursor positions, reactions, locks, and chat history are temporary. Lock handlers exist on the gateway, while the current canvas primarily sends element updates directly. Collaborative edits to the same element use the latest update received by the server.
