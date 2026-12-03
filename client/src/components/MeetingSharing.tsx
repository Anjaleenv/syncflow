"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Copy, Users, X } from "lucide-react";
import { api, type Workspace } from "@/lib/api";

export default function MeetingSharing({ roomId }: { roomId: string }) {
  const [open, setOpen] = useState(false);
  const [space, setSpace] = useState<Workspace | null>(null);
  const [choice, setChoice] = useState<Workspace["guestRole"]>("none");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const panelId = useId();
  const selectId = useId();
  const button =
    "inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm hover:bg-white/15 disabled:opacity-40";
  async function show() {
    setOpen(true);
    setBusy(true);
    setError("");
    setMessage("");
    setSpace(null);
    try {
      const result = await api<Workspace>(`workspaces/${roomId}`);
      setSpace(result);
      setChoice(result.guestRole);
    } catch {
      setError(
        "This meeting is private or your session expired. Ask the host for access, or log in with the invited account.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `${location.origin}/room/${encodeURIComponent(roomId)}`,
      );
      setMessage(
        space?.guestRole === "none"
          ? "Link copied. Only the host and accepted invitees can join."
          : "Link copied. Anyone you share it with can join without an email invitation.",
      );
    } catch {
      setError(
        "Could not copy. Copy the meeting address from your browser instead.",
      );
    }
  }
  async function save() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const updated = await api<Workspace>(`workspaces/${roomId}`, "PATCH", {
        guestRole: choice,
      });
      setSpace(updated);
      setMessage(
        "Access saved. Copy the meeting link below. If you were in the call, rejoin to reconnect after the access change.",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save access. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="basis-full">
      <button
        type="button"
        className={button}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => (open ? setOpen(false) : void show())}
      >
        <Users size={16} />
        Invite people & manage access
      </button>
      {open && (
        <section
          id={panelId}
          aria-label="Invite people"
          className="mt-3 max-w-2xl rounded-2xl border border-white/15 bg-neutral-900 p-5 text-sm"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">
              Invite people to this meeting
            </h2>
            <button
              type="button"
              className={button}
              onClick={() => setOpen(false)}
              aria-label="Close sharing"
            >
              <X size={16} />
            </button>
          </div>
          {error && (
            <p role="alert" className="my-3 text-amber-200">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="my-3 text-emerald-200">
              {message}
            </p>
          )}
          {busy && !space && <p className="my-3">Checking meeting access…</p>}
          {space && (
            <>
              <p className="my-3 text-neutral-300">
                Current access:{" "}
                <strong>
                  {space.guestRole === "none"
                    ? "Private — accepted invitations only"
                    : "Anyone with the meeting link can join"}
                </strong>
                .
              </p>
              {space.role === "owner" && !space.legacy ? (
                <>
                  <label htmlFor={selectId} className="block font-medium">
                    Who can join using this link?
                  </label>
                  <select
                    id={selectId}
                    value={choice}
                    disabled={busy}
                    onChange={(event) =>
                      setChoice(event.target.value as Workspace["guestRole"])
                    }
                    className="my-2 w-full rounded-xl border border-white/20 bg-neutral-950 p-3 text-white"
                  >
                    <option value="none">Invited people only</option>
                    <option value="viewer">
                      Anyone with the link — join meeting and view board
                    </option>
                    <option value="editor">
                      Anyone with the link — join meeting and edit board
                    </option>
                  </select>
                  <p className="mb-3 text-neutral-400">
                    Anyone with the link can join without signing in or
                    receiving an email. Choose “Invited people only” to keep
                    access private.
                  </p>
                  <button
                    type="button"
                    disabled={busy || choice === space.guestRole}
                    onClick={() => void save()}
                    className={button}
                  >
                    {busy ? "Saving…" : "Save access"}
                  </button>
                  <p className="mt-4 text-neutral-400">
                    For a private meeting, use{" "}
                    <Link
                      className="text-emerald-300 underline"
                      href={`/workspaces/${roomId}`}
                    >
                      Invite specific people
                    </Link>
                    . Each person must accept their invitation with the matching
                    verified account. If email delivery fails, share the
                    generated invitation link directly.
                  </p>
                </>
              ) : (
                <p className="my-3 text-neutral-400">
                  The host controls who can join.{" "}
                  {space.guestRole === "none"
                    ? "A copied room link does not grant access; ask the host to invite your account or enable link access."
                    : "Share the meeting link below to invite someone."}
                </p>
              )}
              <button
                type="button"
                disabled={busy || choice !== space.guestRole}
                className={`${button} mt-4`}
                onClick={() => void copy()}
              >
                <Copy size={16} />
                Copy meeting link
              </button>
              {choice !== space.guestRole && (
                <p className="mt-2 text-amber-200">
                  Save your access change before copying the link.
                </p>
              )}
            </>
          )}
          {!space && !busy && (
            <Link href="/login" className={`${button} mt-3`}>
              Log in
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
