/** Resolve the API destination without letting an unusable override break a valid public backend. */
export function getBackendOrigin(env = process.env) {
  const candidates = [
    env.AUTH_SERVER_URL?.trim(),
    env.NEXT_PUBLIC_SOCKET_URL?.trim(),
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      const url = new URL(candidate);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.pathname !== "/" ||
        url.search ||
        url.hash
      )
        continue;
      if (
        env.VERCEL === "1" &&
        (url.protocol !== "https:" ||
          ["localhost", "127.0.0.1", "[::1]", "0.0.0.0"].includes(url.hostname))
      )
        continue;
      return url.origin;
    } catch {
      /* Try the existing public backend setting without logging environment values. */
    }
  }
  if (candidates.length || env.VERCEL === "1") {
    throw new Error(
      "Configure AUTH_SERVER_URL or NEXT_PUBLIC_SOCKET_URL as a valid backend HTTP(S) origin without a path or credentials. Vercel requires a public HTTPS origin; localhost is only supported locally.",
    );
  }
  return "http://localhost:3000";
}
