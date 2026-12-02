export type EmailActionMode = "forgot" | "reset" | "verify" | "invite";
export function emailTokenKey(mode: EmailActionMode) {
  return mode === "invite"
    ? "syncflow_pending_invite"
    : `syncflow_pending_${mode}`;
}
// Session storage survives refreshes after the sensitive fragment is removed from the URL.
export function rememberEmailToken(
  mode: EmailActionMode,
  hash: string,
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
) {
  if (mode === "forgot") return "";
  const token = new URLSearchParams(hash.replace(/^#/, "")).get("token");
  const key = emailTokenKey(mode);
  if (token !== null) {
    if (/^[a-f0-9]{64}$/.test(token)) {
      storage.setItem(key, token);
      return token;
    }
    storage.removeItem(key);
    return "";
  }
  const saved = storage.getItem(key) || "";
  return /^[a-f0-9]{64}$/.test(saved) ? saved : "";
}
