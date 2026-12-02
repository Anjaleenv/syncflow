"use client";
import { useEffect, useState, useRef, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AccountShell, {
  fieldClass,
  buttonClass,
  panelClass,
} from "./AccountShell";
import { api, workspaceUrl, type Workspace } from "@/lib/api";
export default function EmailAction({
  mode,
}: {
  mode: "forgot" | "reset" | "verify" | "invite";
}) {
  const [token, setToken] = useState("");
  const initialToken = useRef("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const router = useRouter();
  useEffect(() => {
    const fromLink = new URLSearchParams(location.hash.slice(1)).get("token");
    if (fromLink) initialToken.current = fromLink;
    const value =
      fromLink ||
      initialToken.current ||
      (mode === "invite"
        ? sessionStorage.getItem("syncflow_pending_invite")
        : "") ||
      "";
    if (mode === "invite" && fromLink)
      sessionStorage.setItem("syncflow_pending_invite", fromLink);
    // Keep the token out of referrers and browser URL history after it has been read.
    if (fromLink) history.replaceState(null, "", location.pathname);
    const timer = setTimeout(() => {
      setToken(value);
      setReady(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [mode]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (mode === "reset" && data.password !== data.confirmPassword) {
      setError("Passwords do not match.");
      setBusy(false);
      return;
    }
    try {
      if (mode === "invite") {
        const workspace = await api<Workspace>(
          "workspaces/accept-invitation",
          "POST",
          { token },
        );
        sessionStorage.removeItem("syncflow_pending_invite");
        router.push(workspaceUrl(workspace));
        return;
      }
      const path =
        mode === "forgot"
          ? "forgot-password"
          : mode === "reset"
            ? "reset-password"
            : "verify";
      const result = await api<{ message?: string }>(`auth/${path}`, "POST", {
        ...data,
        token,
      });
      setMessage(
        result.message ||
          (mode === "verify"
            ? "Email verified. You can now send and accept invitations."
            : "Password updated. Log in with your new password."),
      );
      setDone(true);
      window.dispatchEvent(new Event("account:updated"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const title = {
    forgot: "Forgot your password?",
    reset: "Choose a new password",
    verify: "Verify your email",
    invite: "Join your team",
  }[mode];
  return (
    <AccountShell>
      <section className={`${panelClass} mx-auto max-w-lg`}>
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="my-5 text-slate-500">
          {mode === "invite"
            ? "Log in with the invited email address and verify it in settings, then accept the invitation."
            : mode === "verify"
              ? "Confirm that this email address belongs to you."
              : mode === "forgot"
                ? "We’ll email you a link to reset your password."
                : "Use at least 8 characters. Your other sessions will be signed out."}
        </p>
        {error && (
          <p role="alert" className="mb-4 text-red-500">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="mb-4 text-emerald-600">
            {message}
          </p>
        )}
        {!ready ? (
          <p>Loading…</p>
        ) : !done && (mode === "forgot" || token) ? (
          <form onSubmit={submit} className="space-y-5">
            {mode === "forgot" && (
              <label className="block">
                Email
                <input
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  className={`${fieldClass} mt-2`}
                />
              </label>
            )}
            {mode === "reset" && (
              <>
                <label className="block">
                  New password
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <label className="block">
                  Confirm password
                  <input
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                    className={`${fieldClass} mt-2`}
                  />
                </label>
              </>
            )}
            <button disabled={busy} className={buttonClass}>
              {busy
                ? "Please wait…"
                : {
                    forgot: "Send reset link",
                    reset: "Reset password",
                    verify: "Verify email",
                    invite: "Accept invitation",
                  }[mode]}
            </button>
          </form>
        ) : (
          !done && (
            <p>
              Open the complete link from your email.{" "}
              {mode === "reset" ? (
                <Link className="underline" href="/forgot-password">
                  Request a new link
                </Link>
              ) : (
                <Link className="underline" href="/settings">
                  Open settings
                </Link>
              )}
            </p>
          )
        )}
        <div className="mt-7 flex flex-wrap gap-4 text-sm text-indigo-500">
          {mode === "invite" ? (
            <>
              <Link href="/login?next=/invite">Log in</Link>
              <Link href="/signup?next=/invite">Sign up</Link>
              <Link href="/settings">Verify email in settings</Link>
            </>
          ) : (
            <>
              <Link href="/login">Log in</Link>
              <Link href="/dashboard">Dashboard</Link>
              {mode === "verify" && (
                <Link href="/invite">Continue invitation</Link>
              )}
            </>
          )}
        </div>
      </section>
    </AccountShell>
  );
}
