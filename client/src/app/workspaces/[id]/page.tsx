"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import AccountShell, {
  fieldClass,
  panelClass,
  buttonClass,
} from "@/components/AccountShell";
import { api, workspaceUrl, type Workspace } from "@/lib/api";
interface Invitation {
  id: string;
  email: string;
  role: string;
  expires: number;
}
export default function WorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [space, setSpace] = useState<Workspace | null>(null);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  useEffect(() => {
    let active = true;
    api<Workspace>(`workspaces/${id}`)
      .then(async (w) => {
        if (!active) return;
        setSpace(w);
        if (w.role === "owner") {
          const invites = await api<Invitation[]>(
            `workspaces/${id}/invitations`,
          );
          if (active) setInvitations(invites);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [id]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    void run(async () => {
      setSpace(await api(`workspaces/${id}`, "PATCH", data));
      setMessage("Workspace updated.");
    });
  }
  function invite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    void run(async () => {
      const result = await api<{ url: string; emailSent: boolean }>(
        `workspaces/${id}/invitations`,
        "POST",
        { ...data, sendEmail: data.sendEmail === "on" },
      );
      setLink(result.url);
      setMessage(
        result.emailSent
          ? "Invitation created. Delivery requested."
          : data.sendEmail === "on"
            ? "Invitation created, but the email could not be sent. Copy the link below to share it."
            : "Invitation created. Copy the link below to share it.",
      );
      setInvitations(await api(`workspaces/${id}/invitations`));
    });
  }
  async function copy(value: string) {
    await navigator.clipboard.writeText(value);
    setMessage("Link copied.");
  }
  return (
    <AccountShell>
      <Link href="/dashboard" className="text-indigo-500">
        ← Dashboard
      </Link>
      {error && (
        <p role="alert" className="my-4 text-red-500">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="my-4 text-emerald-600">
          {message}
        </p>
      )}
      {!space ? (
        !error && <p className="mt-8">Loading workspace…</p>
      ) : (
        <>
          <h1 className="my-6 text-3xl font-bold">{space.title}</h1>
          <Link href={workspaceUrl(space)} className={buttonClass}>
            Open workspace
          </Link>
          {space.role !== "owner" ? (
            <p className="mt-6">
              Your role: {space.role}. The owner manages access.
            </p>
          ) : (
            <div className="mt-8 grid gap-6 lg:grid-cols-2">
              <section className={panelClass}>
                <h2 className="mb-5 text-xl font-bold">
                  Workspace & guest links
                </h2>
                <form onSubmit={save} className="space-y-4">
                  <label className="block">
                    Name
                    <input
                      key={space.title}
                      name="title"
                      defaultValue={space.title}
                      required
                      maxLength={200}
                      className={`${fieldClass} mt-2`}
                    />
                  </label>
                  <label className="block">
                    Anyone with the workspace link
                    <select
                      key={space.guestRole}
                      name="guestRole"
                      defaultValue={space.guestRole}
                      className={`${fieldClass} mt-2`}
                    >
                      <option value="none">
                        No access — invitation required
                      </option>
                      <option value="viewer">
                        Can view the board and join meetings
                      </option>
                      <option value="editor">
                        Can edit the board and join meetings
                      </option>
                    </select>
                  </label>
                  <p className="text-sm text-slate-500">
                    Guest access applies to anyone with the link, including
                    removed members. Disable it to make the workspace private.
                  </p>
                  <button disabled={busy} className={buttonClass}>
                    Save settings
                  </button>
                </form>
                {space.guestRole !== "none" && (
                  <button
                    disabled={busy}
                    className="mt-5 text-indigo-500 underline"
                    onClick={() =>
                      void run(() =>
                        copy(`${location.origin}${workspaceUrl(space)}`),
                      )
                    }
                  >
                    Copy guest workspace link
                  </button>
                )}
              </section>
              <section className={panelClass}>
                <h2 className="mb-5 text-xl font-bold">Invite a teammate</h2>
                <form onSubmit={invite} className="space-y-4">
                  <label className="block">
                    Email
                    <input
                      name="email"
                      type="email"
                      required
                      className={`${fieldClass} mt-2`}
                    />
                  </label>
                  <label className="block">
                    Role
                    <select name="role" className={`${fieldClass} mt-2`}>
                      <option value="editor">
                        Editor — can change the board
                      </option>
                      <option value="viewer">
                        Viewer — can view the board
                      </option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="sendEmail" defaultChecked />{" "}
                    Send invitation email
                  </label>
                  <p className="text-sm text-slate-500">
                    Invitations expire in seven days. Teammates must verify the
                    invited email address.
                  </p>
                  <button disabled={busy} className={buttonClass}>
                    Create invitation
                  </button>
                </form>
                {link && (
                  <div className="mt-4">
                    <label className="block text-sm">
                      Invitation link
                      <input
                        readOnly
                        value={link}
                        className={`${fieldClass} mt-2`}
                        onFocus={(e) => e.target.select()}
                      />
                    </label>
                    <button
                      className="mt-2 text-indigo-500 underline"
                      onClick={() => void run(() => copy(link))}
                    >
                      Copy invitation
                    </button>
                  </div>
                )}
              </section>
              <section className={panelClass}>
                <h2 className="mb-5 text-xl font-bold">Members</h2>
                <p className="mb-4 text-sm text-slate-500">
                  You are the owner.
                </p>
                {space.members?.length ? (
                  space.members.map((member) => (
                    <div
                      key={member.email}
                      className="mb-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <span className="break-all">{member.email}</span>
                      <select
                        aria-label={`Role for ${member.email}`}
                        disabled={busy}
                        value={member.role}
                        className="rounded-lg border p-2 dark:bg-slate-800"
                        onChange={(e) => {
                          const role = e.target.value;
                          void run(async () => {
                            setSpace(
                              await api(`workspaces/${id}/members`, "PATCH", {
                                email: member.email,
                                role,
                              }),
                            );
                          });
                        }}
                      >
                        <option value="editor">Editor</option>
                        <option value="viewer">Viewer</option>
                        <option value="remove">Remove member</option>
                      </select>
                    </div>
                  ))
                ) : (
                  <p>No teammates yet.</p>
                )}
              </section>
              <section className={panelClass}>
                <h2 className="mb-5 text-xl font-bold">Pending invitations</h2>
                {invitations.length ? (
                  invitations.map((invite) => (
                    <div
                      key={invite.id}
                      className="mb-4 flex flex-wrap justify-between gap-3"
                    >
                      <span>
                        {invite.email} · {invite.role}
                        <small className="block text-slate-500">
                          Expires{" "}
                          {new Date(invite.expires).toLocaleDateString()}
                        </small>
                      </span>
                      <button
                        disabled={busy}
                        className="text-red-500 underline"
                        onClick={() =>
                          void run(async () => {
                            await api(
                              `workspaces/${id}/invitations/${invite.id}`,
                              "DELETE",
                            );
                            setInvitations((invites) =>
                              invites.filter((i) => i.id !== invite.id),
                            );
                          })
                        }
                      >
                        Revoke
                      </button>
                    </div>
                  ))
                ) : (
                  <p>No pending invitations.</p>
                )}
              </section>
              <section className={`${panelClass} lg:col-span-2`}>
                <h2 className="text-xl font-bold">Delete workspace</h2>
                <p className="my-3 text-slate-500">
                  This removes access for everyone. This action cannot be
                  undone.
                </p>
                <button
                  disabled={busy}
                  className="text-red-500 underline"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Delete this workspace and revoke access for everyone?",
                      )
                    )
                      void run(async () => {
                        await api(`workspaces/${id}`, "DELETE");
                        router.push("/dashboard");
                      });
                  }}
                >
                  Delete workspace
                </button>
              </section>
            </div>
          )}
        </>
      )}
    </AccountShell>
  );
}
