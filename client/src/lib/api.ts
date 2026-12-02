export interface Account {
  name: string;
  email: string;
  avatar: string;
  verified: boolean;
}
export interface Workspace {
  id: string;
  kind: "board" | "meeting";
  title: string;
  role: "owner" | "editor" | "viewer";
  guestRole: "none" | "editor" | "viewer";
  createdAt: number;
  lastOpened?: number;
  members?: { email: string; role: "editor" | "viewer" }[];
  legacy?: boolean;
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method,
    cache: "no-store",
    ...(method !== "GET"
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body || {}),
        }
      : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new ApiError(
      typeof result.message === "string"
        ? result.message
        : "Request failed. Please try again.",
      response.status,
    );
  return result;
}
export function workspaceUrl(workspace: Pick<Workspace, "id" | "kind">) {
  return workspace.kind === "board"
    ? `/board?room=${workspace.id}`
    : `/room/${workspace.id}`;
}
