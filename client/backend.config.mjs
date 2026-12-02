/** Resolve the same backend used by Socket.IO unless an API override is supplied. */
export function getBackendOrigin(env = process.env) {
  const configured =
    env.AUTH_SERVER_URL?.trim() || env.NEXT_PUBLIC_SOCKET_URL?.trim();
  if (!configured && env.VERCEL === "1") {
    throw new Error(
      "Set AUTH_SERVER_URL or NEXT_PUBLIC_SOCKET_URL to your public backend URL in Vercel, then redeploy.",
    );
  }
  const url = new URL(configured || "http://localhost:3000");
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "The backend URL must be an HTTP(S) origin without a path, query, or credentials.",
    );
  }
  if (
    env.VERCEL === "1" &&
    (url.protocol !== "https:" ||
      ["localhost", "127.0.0.1", "[::1]", "0.0.0.0"].includes(url.hostname))
  ) {
    throw new Error(
      "Vercel requires a public HTTPS backend URL; localhost cannot receive production API requests.",
    );
  }
  return url.origin;
}
