import { getPublicBackendOrigin } from "../../backend.config.mjs";

export const SERVER_URL = getPublicBackendOrigin(
  process.env.NEXT_PUBLIC_SOCKET_URL,
  process.env.NODE_ENV === "production",
);

export function getIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
  if (process.env.NEXT_PUBLIC_TURN_URL) {
    servers.push({
      urls: process.env.NEXT_PUBLIC_TURN_URL.split(","),
      username: process.env.NEXT_PUBLIC_TURN_USERNAME,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL,
    });
  }
  return servers;
}
