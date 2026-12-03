"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function AuthForm({ signup = false }: { signup?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [passwordChanged, setPasswordChanged] = useState(false);
  useEffect(() => {
    const timer = setTimeout(
      () =>
        setPasswordChanged(
          new URLSearchParams(window.location.search).get("changed") === "1",
        ),
      0,
    );
    return () => clearTimeout(timer);
  }, []);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = await api<{ verificationSent?: boolean }>(
        `auth/${signup ? "signup" : "login"}`,
        "POST",
        data,
      );
      if (signup && result.verificationSent === false)
        sessionStorage.setItem(
          "syncflow_email_notice",
          "Your account was created, but the verification email could not be sent. Open settings to check email availability and retry.",
        );
      const next = new URLSearchParams(window.location.search).get("next");
      const destination =
        next && ["/invite", "/settings", "/dashboard", "/chat"].includes(next)
          ? next
          : sessionStorage.getItem("syncflow_pending_invite")
            ? "/invite"
            : "/dashboard";
      router.push(destination);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Connection failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const input =
    "w-full rounded-xl border border-slate-300 bg-transparent px-4 py-3 dark:border-slate-600";
  return (
    <main
      style={{ minHeight: "calc(100dvh - var(--app-navbar-height, 0px))" }}
      className="flex items-center justify-center bg-slate-50 px-6 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
    >
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-lg dark:border-slate-700 dark:bg-slate-900">
        <Link href="/" className="font-bold text-indigo-500">
          SyncFlow.
        </Link>
        <h1 className="mt-8 text-3xl font-bold">
          {signup ? "Create your account" : "Welcome back"}
        </h1>
        <p className="mt-2 text-slate-500">Your ideas. Your team. In sync.</p>
        {passwordChanged && !signup && (
          <p
            role="status"
            className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
          >
            Password updated. You’ve been signed out on all devices. Log in with
            your new password.
          </p>
        )}
        <form onSubmit={submit} className="mt-8 space-y-5">
          {signup && (
            <label className="block space-y-2">
              <span>Name</span>
              <input
                className={input}
                name="name"
                autoComplete="name"
                required
                maxLength={100}
              />
            </label>
          )}
          <label className="block space-y-2">
            <span>Email</span>
            <input
              className={input}
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </label>
          <label className="block space-y-2">
            <span>Password</span>
            <input
              className={input}
              name="password"
              type="password"
              autoComplete={signup ? "new-password" : "current-password"}
              required
              minLength={8}
              maxLength={128}
            />
          </label>
          {signup && (
            <p className="text-sm text-slate-500">Use at least 8 characters.</p>
          )}
          {error && (
            <p role="alert" className="text-red-500">
              {error}
            </p>
          )}
          <button
            disabled={busy}
            className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Please wait…" : signup ? "Create account" : "Log in"}
          </button>
        </form>
        {!signup && (
          <p className="mt-5 text-sm">
            <Link className="text-indigo-500 underline" href="/forgot-password">
              Forgot password?
            </Link>
          </p>
        )}
        <p className="mt-6 text-sm">
          {signup ? "Already have an account?" : "New to SyncFlow?"}{" "}
          <Link
            className="text-indigo-500 underline"
            href={signup ? "/login" : "/signup"}
          >
            {signup ? "Log in" : "Sign up"}
          </Link>
        </p>
      </section>
    </main>
  );
}
