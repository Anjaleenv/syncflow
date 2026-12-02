"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AccountShell, {
  fieldClass,
  panelClass,
  buttonClass,
} from "@/components/AccountShell";
import { useAccount } from "@/hooks/useAccount";
import { api, workspaceUrl, type Workspace } from "@/lib/api";
interface Meeting {
  id: string;
  title: string;
  startsAt?: string;
  date: string;
  time: string;
}
export default function DashboardPage() {
  const { account, loading, error: accountError } = useAccount();
  const [spaces, setSpaces] = useState<Workspace[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [error, setError] = useState("");
  const [emailNotice, setEmailNotice] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      const notice = sessionStorage.getItem("syncflow_email_notice");
      if (notice) {
        setEmailNotice(notice);
        sessionStorage.removeItem("syncflow_email_notice");
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  const [fetching, setFetching] = useState(true);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  useEffect(() => {
    if (!account) return;
    let active = true;
    Promise.all([api<Workspace[]>("workspaces"), api<Meeting[]>("meetings")])
      .then(([spaces, meetings]) => {
        if (active) {
          setSpaces(spaces);
          setMeetings(
            meetings
              .filter(
                (m) =>
                  Date.parse(m.startsAt || `${m.date}T${m.time}`) >= Date.now(),
              )
              .sort(
                (a, b) =>
                  Date.parse(a.startsAt || `${a.date}T${a.time}`) -
                  Date.parse(b.startsAt || `${b.date}T${b.time}`),
              ),
          );
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, [account]);
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const space = await api<Workspace>("workspaces", "POST", body);
      router.push(workspaceUrl(space));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AccountShell>
      {loading ? (
        <p>Loading your account…</p>
      ) : !account ? (
        <p>
          {accountError || "Log in to see your saved work."}{" "}
          <Link href="/login" className="text-indigo-500 underline">
            Log in
          </Link>
        </p>
      ) : (
        <>
          <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
            Your workspace
          </p>
          <h1 className="mt-2 text-4xl font-bold">
            Welcome back, {account.name}.
          </h1>
          <p className="mt-3 text-slate-500">
            Pick up an idea, bring your team together, or start something new.
          </p>
          {emailNotice && !account.verified && (
            <p
              role="status"
              className="my-4 rounded-xl border border-amber-400 p-4 text-sm"
            >
              {emailNotice}
            </p>
          )}
          {!account.verified && (
            <p className="my-6 rounded-xl border border-amber-400 p-4">
              Verify your email to send and accept invitations.{" "}
              <Link href="/settings" className="underline">
                Open settings
              </Link>
            </p>
          )}
          {error && (
            <p role="alert" className="my-4 text-red-500">
              {error}
            </p>
          )}
          <form
            onSubmit={create}
            className={`${panelClass} my-8 grid gap-4 md:grid-cols-[1fr_auto_auto]`}
          >
            <label>
              <span className="mb-2 block text-sm">Workspace name</span>
              <input
                name="title"
                placeholder="Your next big idea"
                required
                maxLength={200}
                className={fieldClass}
              />
            </label>
            <label>
              <span className="mb-2 block text-sm">Type</span>
              <select name="kind" className={fieldClass}>
                <option value="board">Whiteboard</option>
                <option value="meeting">Instant meeting</option>
              </select>
            </label>
            <button disabled={busy} className={`${buttonClass} self-end`}>
              {busy ? "Creating…" : "Create private workspace"}
            </button>
          </form>
          <div className="grid gap-8 lg:grid-cols-[2fr_1fr]">
            <section>
              <h2 className="mb-4 text-2xl font-bold">Boards & meetings</h2>
              {fetching ? (
                <p>Loading workspaces…</p>
              ) : spaces.length === 0 ? (
                <p className={panelClass}>
                  Your saved work will appear here. Create your first private
                  workspace above.
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {spaces.map((space) => (
                    <article key={space.id} className={panelClass}>
                      <p className="text-xs uppercase tracking-wider text-slate-500">
                        {space.kind} · {space.role}
                      </p>
                      <h3 className="my-3 break-words text-xl font-semibold">
                        {space.title}
                      </h3>
                      {space.lastOpened && (
                        <p className="mb-4 text-xs text-slate-500">
                          Last opened{" "}
                          {new Date(space.lastOpened).toLocaleString()}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-4">
                        <Link
                          href={workspaceUrl(space)}
                          className="font-semibold text-indigo-500"
                        >
                          Open workspace →
                        </Link>
                        <Link
                          href={`/workspaces/${space.id}`}
                          className="text-sm underline"
                        >
                          {space.role === "owner"
                            ? "Manage & share"
                            : "Details"}
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
            <aside>
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-2xl font-bold">Upcoming</h2>
                <Link
                  href="/meetings?schedule=1"
                  className="text-sm text-indigo-500"
                >
                  Schedule
                </Link>
              </div>
              <div className={`${panelClass} space-y-5`}>
                {meetings.length ? (
                  meetings.map((m) => (
                    <div key={m.id}>
                      <Link
                        href={`/room/${m.id}`}
                        className="font-semibold text-indigo-500"
                      >
                        {m.title}
                      </Link>
                      <p className="mt-1 text-sm text-slate-500">
                        {new Date(
                          m.startsAt || `${m.date}T${m.time}`,
                        ).toLocaleString()}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500">No upcoming meetings.</p>
                )}
              </div>
            </aside>
          </div>
        </>
      )}
    </AccountShell>
  );
}
