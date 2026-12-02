# SyncFlow frontend

Read the [implementation guide](../migration/IMPLEMENTATION_GUIDE.md) for features, Supabase setup, and verification. The frontend runs on port 3001 and connects to the NestJS backend on port 3000 locally. Production builds use Webpack through `npm run build`.

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3001](http://localhost:3001) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Accounts and workspaces

Use `/signup` or `/login` to open your personal `/dashboard`. Create private boards and meetings there, or schedule meetings at `/meetings`. Workspace owners manage sharing at `/workspaces/:id`; `/settings` provides profile, avatar, email verification and password changes. `/forgot-password` starts account recovery.

Set `NEXT_PUBLIC_SOCKET_URL` to your backend origin before building/restarting. Both Socket.IO and the API proxy use it. Optionally set `AUTH_SERVER_URL` to override the API destination. An invalid override falls back to a valid `NEXT_PUBLIC_SOCKET_URL` without logging environment values. Production falls back to this project’s existing backend, `https://syncflow-r46h.onrender.com`, when neither setting contains a usable origin. Development defaults to `http://localhost:3000`. Browser Socket.IO uses the same documented production fallback. See the [backend configuration guide](../server/README.md#accounts-workspaces-and-sharing) for email delivery setup and guest/role behavior.
