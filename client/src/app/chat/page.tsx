"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import styles from "./chat.module.css";
type Profile = { code: string; name: string; avatar: string };
type Contact = { id: string; contact: Profile };
type Message = { id: string; text: string; timestamp: number; mine: boolean };
export default function ChatPage() {
  const [me, setMe] = useState<Profile | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selected, setSelected] = useState<Contact | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [code, setCode] = useState("");
  const [found, setFound] = useState<Profile | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [signedOut, setSignedOut] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const pending = useRef<{ id: string; text: string; chat: string } | null>(
    null,
  );
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const [profile, list] = await Promise.all([
          api<Profile>("chat/me"),
          api<Contact[]>("chat/conversations"),
        ]);
        if (active) {
          setMe(profile);
          setContacts(list);
          setSignedOut(false);
        }
      } catch (err) {
        if (active) {
          setSignedOut(err instanceof ApiError && err.status === 401);
          setError(err instanceof Error ? err.message : "Unable to load chats");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    let active = true;
    if (!selected) return;
    async function refresh() {
      try {
        const history = await api<Message[]>(
          `chat/conversations/${selected!.id}/messages`,
        );
        if (active) setMessages(history);
      } catch (err) {
        if (active)
          setError(
            err instanceof Error ? err.message : "Unable to load messages",
          );
      }
    }
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selected]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);
  async function lookup(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFound(null);
    setError("");
    try {
      setFound(await api<Profile>("chat/lookup", "POST", { code }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Profile not found");
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    if (!found) return;
    setBusy(true);
    setError("");
    try {
      const chat = await api<Contact>("chat/conversations", "POST", {
        code: found.code,
      });
      setContacts((items) => [
        chat,
        ...items.filter((item) => item.id !== chat.id),
      ]);
      setMessages([]);
      setSelected(chat);
      setFound(null);
      setCode("");
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start chat");
    } finally {
      setBusy(false);
    }
  }
  async function send(event: FormEvent) {
    event.preventDefault();
    if (!selected || !draft.trim() || sending) return;
    setSending(true);
    setError("");
    const chat = selected.id;
    const attempt =
      pending.current?.chat === chat && pending.current.text === draft
        ? pending.current
        : { id: crypto.randomUUID(), text: draft, chat };
    pending.current = attempt;
    try {
      await api(`chat/conversations/${chat}/messages`, "POST", {
        id: attempt.id,
        text: attempt.text,
      });
      pending.current = null;
      setDraft("");
      setMessages(await api<Message[]>(`chat/conversations/${chat}/messages`));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Message could not be sent. Try again.",
      );
    } finally {
      setSending(false);
    }
  }
  function avatar(profile: Profile) {
    return profile.avatar ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img className={styles.avatar} src={profile.avatar} alt="" />
    ) : (
      <span className={styles.avatar}>
        {profile.name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  if (loading) return <main className={styles.page}>Loading your chats…</main>;
  if (signedOut)
    return (
      <main className={styles.page}>
        <h1>Your conversations, together.</h1>
        <p>Log in to get your code and chat with friends.</p>
        <Link href="/login?next=/chat">Log in</Link>
      </main>
    );
  return (
    <main className={styles.page}>
      <header className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>STAY IN SYNC</p>
          <h1>Chat with your people.</h1>
          <p>Share your code. Find a friend. Keep the conversation going.</p>
        </div>
      </header>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <section className={styles.codeCard}>
            <h2>Your chat code</h2>
            <p>Friends can find your profile using this code.</p>
            <code>{me?.code}</code>
            <button
              disabled={!me}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(me!.code);
                  setCopied(true);
                } catch {
                  setError("Copy the code above manually.");
                }
              }}
            >
              {copied ? "Copied!" : "Copy code"}
            </button>
          </section>
          <section className={styles.find}>
            <h2>Find a friend</h2>
            <form onSubmit={lookup}>
              <label htmlFor="friend-code">Their unique code</label>
              <div className={styles.row}>
                <input
                  id="friend-code"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setFound(null);
                  }}
                  placeholder="Paste a chat code"
                  maxLength={40}
                  required
                />
                <button disabled={busy || !code.trim()}>Find</button>
              </div>
            </form>
            {found && (
              <div className={styles.profile}>
                {avatar(found)}
                <strong>{found.name}</strong>
                <button disabled={busy} onClick={start}>
                  Chat
                </button>
              </div>
            )}
          </section>
          <section className={styles.contacts}>
            <h2>
              Contacts <span>{contacts.length}</span>
            </h2>
            {!contacts.length && (
              <p>Your contacts appear here when you start a chat.</p>
            )}
            {contacts.map((item) => (
              <button
                key={item.id}
                disabled={sending}
                className={selected?.id === item.id ? styles.active : ""}
                onClick={() => {
                  setMessages([]);
                  setSelected(item);
                  setDraft("");
                  setError("");
                }}
              >
                {avatar(item.contact)}
                <span>{item.contact.name}</span>
              </button>
            ))}
          </section>
        </aside>
        <section
          className={styles.conversation}
          aria-label="Private conversation"
        >
          {selected ? (
            <>
              <header className={styles.chatHeader}>
                {avatar(selected.contact)}
                <div>
                  <h2>{selected.contact.name}</h2>
                  <small>Private conversation · messages saved</small>
                </div>
              </header>
              <div className={styles.messages} role="log" aria-live="polite">
                {!messages.length && (
                  <p className={styles.empty}>
                    Say hello to {selected.contact.name}.
                  </p>
                )}
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`${styles.bubble} ${message.mine ? styles.mine : ""}`}
                  >
                    <p>{message.text}</p>
                    <time>
                      {new Date(message.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  </div>
                ))}
                <div ref={end} />
              </div>
              <form className={styles.composer} onSubmit={send}>
                <textarea
                  aria-label="Message"
                  placeholder="Write a message…"
                  maxLength={4000}
                  value={draft}
                  disabled={sending}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={2}
                />
                <button disabled={sending || !draft.trim()}>
                  {sending ? "Sending…" : "Send"}
                </button>
              </form>
            </>
          ) : (
            <div className={styles.welcome}>
              <span>↗</span>
              <h2>A little closer, one message at a time.</h2>
              <p>
                Enter a friend’s code to view their profile and start chatting,
                or pick a saved contact.
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
