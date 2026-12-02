import { api, ApiError } from "./api";
// Refresh the one-use ticket on every connection/reconnection; cookies stay HttpOnly.
export function socketAuth(
  callback: (credentials: Record<string, string>) => void,
) {
  void api<{ ticket: string }>("auth/socket-ticket", "POST")
    .then((result) => callback(result))
    .catch((error) => {
      callback(
        error instanceof ApiError && error.status === 401
          ? {}
          : { ticket: "unavailable" },
      );
    });
}
