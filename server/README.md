# SyncFlow backend

Use Node 24 and run `npm run start:dev` on port 3000. Without `DATABASE_URL`, the server uses SQLite in development and production. On Render's free instance, meetings and boards can be lost when the instance is replaced. For durable storage, set `DATABASE_URL` to a PostgreSQL connection string or set `SQLITE_PATH` to a file on a persistent disk. Read the [implementation guide](../migration/IMPLEMENTATION_GUIDE.md) and [SQL schema](sql/schema.sql) for PostgreSQL setup and verification.

<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

This project is already instrumented. Create a free account at [observe.nestjs.com](https://observe.nestjs.com), add an application, and paste the generated app key and secret into the `ObserveModule.forRoot()` call in `src/app.module.ts`.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).

### Accounts, workspaces and sharing

Sign up or log in at `/signup` or `/login`. Successful authentication opens `/dashboard`, showing owned workspaces, accepted invitations, recently opened rooms, and upcoming scheduled meetings. Create boards or instant meetings there; schedule meetings at `/meetings`. New workspaces are private by default.

At `/workspaces/:id`, owners can rename a workspace, invite editors or viewers, change/remove members (which also revoke their obsolete pending invitations), revoke pending invitations, enable guest access, or delete a workspace. Editors can change boards; viewers can view boards and join meetings/chat. Guest access is disabled by default and can be set to viewer or editor. Anyone with a guest link receives that permission, including removed members, until guest access is disabled. Deleted workspace IDs stay blocked; they do not fall back to anonymous rooms. Existing unowned shared rooms keep guest editing and cannot be claimed through the management screen. Legacy scheduled records without owners are not exposed through the personal meetings list.

`/settings` supports display name, photo upload/removal, email verification, password changes, and light/dark/system appearance. Uploaded PNG/JPEG/WebP photos up to 5 MB are center-cropped and resized locally; stored avatars remain at most 60 KB. Profile edits support save/discard, verification status refreshes on window focus, and successful password changes clear the cookie and revoke all sessions in one request. Invitations require a verified matching email address. `/forgot-password` sends a recovery link; `/reset-password`, `/verify-email`, and `/invite` complete their respective actions. Verification links expire in 24 hours, recovery links in 30 minutes, and invitations in seven days. Recovery and verification tokens are hashed in storage and consumed atomically once. Password changes/recovery revoke all previous sessions; logout revokes its session. Never log production email tokens.

#### Configuration

The backend loads `.env` from its working directory if present (Node 24). Copy `.env.example` to `.env` locally and use deployment environment variables in production.

- **Client:** set `NEXT_PUBLIC_SOCKET_URL` to the public backend origin before building/restarting. The API proxy uses `AUTH_SERVER_URL` when supplied, then `NEXT_PUBLIC_SOCKET_URL`, then this project’s public Render origin (`https://syncflow-r46h.onrender.com`) in production or `http://localhost:3000` in development. Invalid optional overrides are skipped without logging their contents. Next.js proxies `/api/auth/*`, `/api/workspaces/*` and `/api/meetings/*` through the client origin. Set `NEXT_PUBLIC_SOCKET_URL` to the public backend URL for Socket.IO, then rebuild.
- **Backend:** set `CLIENT_URL` to the frontend origin (`http://localhost:3001` locally; HTTPS required in production; missing/invalid hosted values fall back to `https://syncflow-space.vercel.app`), `RESEND_API_KEY` to your server-side sending key, and `EMAIL_FROM` to an address on your verified sending domain. The adapter uses the [Resend send-email API](https://resend.com/docs/api-reference/emails/send-email). Keep the key on the backend only.
- **Development:** without email credentials, verification, recovery and requested invitation emails print to the backend console. Copy the complete link including `#token=...`. Links are never returned by recovery/verification APIs. Do not use this mode for production.
- **Production:** email delivery requires configured credentials and an HTTPS client origin. A signup still creates the account if verification delivery fails; users can retry from settings. Owners can copy invitation links if email delivery fails. When email is globally unconfigured, verification and recovery return a clear service-unavailable response. With email configured, recovery responses remain neutral to avoid disclosing account existence. `/auth/email-status` reports only a configuration boolean to logged-in users; it never exposes keys or sender settings. Local console output is explicitly treated as unsent mail, and hosted Render/Vercel instances never log test links.

Accounts, permissions, invitations and sessions persist in the existing SQLite/PostgreSQL store; no additional migration or signing secret is needed. Passwords use salted scrypt hashes. Session cookies are HttpOnly, SameSite=Lax, scoped to `/api`, last seven days, and use Secure in production. Serve the client over HTTPS. One-use 30-second socket tickets authenticate live connections without exposing session cookies to JavaScript. HTTP and Socket.IO both enforce workspace permissions; local access changes disconnect affected sockets immediately. Idle sockets recheck access every 15 seconds. Collaboration state still assumes one backend instance; a multi-instance deployment needs a shared Socket.IO adapter and coordinated board state.

All API mutations require JSON. Rate limits are per backend process and observed IP/route (including proxies); the current limiter is intended for a single backend instance. Use a shared rate limiter and trusted-proxy configuration if scaling. Dashboard queries currently scan workspace/recent records; add indexed account/workspace tables and pagination for larger datasets.

#### Verification

Run `npm run build`, `npm run lint`, `npm test` and `npm run test:e2e` in `server`; run `npm run lint` and `npm run build` in `client`. Integration tests use disposable SQLite databases and mock email delivery. They cover owner isolation, raw socket viewer/edit checks, live revocation, guest access, invitation identity and verification requirements, token expiry/reuse, password recovery and session invalidation. Configure a real sending domain to verify email deliverability separately.


#### Enable real email delivery

Email is currently a required deployment setup step, not an inbox-delivery guarantee from the automated tests:

1. Create a Resend account and verify a sending domain.
2. Create a sending API key, then add `RESEND_API_KEY` and `EMAIL_FROM=SyncFlow <noreply@your-verified-domain.com>` to the **Render backend** environment. Never add the sending key to a `NEXT_PUBLIC_` variable or commit it to Git.
3. Set `CLIENT_URL=https://syncflow-space.vercel.app` (or your verified custom frontend origin), then redeploy the backend.
4. In Settings, send a verification email and check the inbox/spam folder. Open the link, refresh it once to confirm it survives reload, then verify. Request a password-reset email separately and test an invitation to a teammate's verified address.

The audit covers provider request formatting and receipts, rejected/failed provider requests, missing email configuration, verification resends and account-scoped throttling, token expiry/reuse and refresh persistence, profile photos, password/session revocation, invitations/member permissions, meeting persistence, and room-scoped chat/signaling. Real inbox delivery, spam placement, and a two-device camera/microphone/screen-sharing session require live checks after email setup and on the target devices.

### Brevo HTTPS email (alternative without your own domain)

Create a free Brevo account, complete account activation, and add a sender under
Settings → Senders, Domains, IPs → Senders. Verify the sender email using the code
sent to that inbox. Enable transactional sending (subject to Brevo approval).
Free-domain senders may be rewritten by Brevo for authentication; inbox placement
is not guaranteed. Use the HTTPS API, because Render Free blocks SMTP ports.

In the Render backend environment, set `BREVO_API_KEY` and `BREVO_FROM_EMAIL`
(the exact verified sender email), keeping `CLIENT_URL` set to the frontend URL.
Save and redeploy. Brevo takes priority if its key is present; an incomplete Brevo
setup never falls back to Resend's restricted test sender. Never commit the key.
Verify delivery through a real verification email and Brevo's transactional logs.
A provider receipt confirms acceptance, not inbox delivery.
