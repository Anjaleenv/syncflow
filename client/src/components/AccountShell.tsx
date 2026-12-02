"use client";
import type { ReactNode } from "react";
export const fieldClass =
  "w-full rounded-xl border border-slate-300 bg-transparent px-4 py-3 dark:border-slate-600";
export const buttonClass =
  "inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-500 disabled:opacity-50";
export const panelClass =
  "rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900";
export default function AccountShell({ children }: { children: ReactNode }) {
  return (
    <div
      style={{ minHeight: "calc(100dvh - var(--app-navbar-height, 0px))" }}
      className="bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
    >
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
    </div>
  );
}
