// This is the existing public backend for this project, also documented in migration/HANDOVER.md.
export const PRODUCTION_BACKEND_ORIGIN = "https://syncflow-r46h.onrender.com";

function configuredOrigin(value, publicOnly = false) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return null;
    if (
      publicOnly &&
      (url.protocol !== "https:" ||
        ["localhost", "127.0.0.1", "[::1]", "0.0.0.0"].includes(url.hostname))
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Same backend fallback for browser Socket.IO connections and server-side API rewrites. */
export function getPublicBackendOrigin(value, production = false) {
  return (
    configuredOrigin(value) ||
    (production ? PRODUCTION_BACKEND_ORIGIN : "http://localhost:3000")
  );
}

export function getBackendOrigin(env = process.env) {
  const publicOnly = env.VERCEL === "1";
  for (const value of [env.AUTH_SERVER_URL, env.NEXT_PUBLIC_SOCKET_URL]) {
    const origin = configuredOrigin(value, publicOnly);
    if (origin) return origin;
  }
  // Keep this deployed application connected to its documented backend even if optional
  // overrides are absent or malformed. Never print environment values to build logs.
  if (publicOnly || env.NODE_ENV === "production")
    return PRODUCTION_BACKEND_ORIGIN;
  if (env.AUTH_SERVER_URL?.trim() || env.NEXT_PUBLIC_SOCKET_URL?.trim()) {
    throw new Error(
      "Configure the backend as an HTTP(S) origin without a path, query, or credentials.",
    );
  }
  return "http://localhost:3000";
}
