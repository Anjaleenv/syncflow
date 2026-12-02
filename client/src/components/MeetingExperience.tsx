"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, type Account } from "@/lib/api";
import { useMeeting } from "@/hooks/useMeeting";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  PhoneOff,
  MessageSquare,
  X,
  Copy,
  Users,
  Layout,
} from "lucide-react";

function VideoTile({
  stream,
  name,
  muted = false,
  videoOff = false,
  error,
}: {
  stream?: MediaStream | null;
  name: string;
  muted?: boolean;
  videoOff?: boolean;
  error?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream || null;
      void ref.current.play().catch(() => {});
    }
  }, [stream]);
  return (
    <div className="relative min-h-44 overflow-hidden rounded-2xl bg-neutral-900 border border-white/10 flex items-center justify-center aspect-video">
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={muted}
        className={`absolute inset-0 h-full w-full object-contain ${videoOff ? "opacity-0" : ""}`}
      />
      {(videoOff || !stream) && (
        <div className="text-4xl text-emerald-300 font-semibold">
          {name.slice(0, 1).toUpperCase()}
        </div>
      )}
      <span className="absolute bottom-3 left-3 rounded-lg bg-black/70 px-3 py-1 text-xs text-white">
        {name}
      </span>
      {error && (
        <span
          role="status"
          className="absolute inset-x-2 top-2 rounded bg-red-950/90 p-2 text-xs text-red-100"
        >
          {error}
        </span>
      )}
    </div>
  );
}

export default function MeetingExperience({
  roomId,
  compact = false,
  onLeave,
}: {
  roomId: string;
  compact?: boolean;
  onLeave?: () => void;
}) {
  const call = useMeeting(roomId);
  const [name, setName] = useState("");
  useEffect(() => {
    let active = true;
    void api<Account>('auth/me').then(account => { if (active) setName(current => current || account.name); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const [ended, setEnded] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [readAt, setReadAt] = useState(0);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const lastMessage = call.messages.at(-1);
  const unread = call.messages.filter(
    (message) => message.senderId !== call.selfId && message.timestamp > readAt,
  ).length;

  useEffect(() => {
    if (chatOpen) {
      bottom.current?.scrollIntoView({ block: "nearest" });
    }
  }, [chatOpen, lastMessage]);

  function leave() {
    call.leave();
    setEnded(true);
    onLeave?.();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/room/${encodeURIComponent(roomId)}`,
      );
      setCopied(true);
      setCopyError("");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(
        "Could not copy. Share the meeting URL from your address bar.",
      );
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (sending || !draft.trim()) return;
    setSending(true);
    if (await call.sendMessage(draft)) setDraft("");
    setSending(false);
  }

  const buttonClass =
    "inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm hover:bg-white/15 disabled:opacity-40";
  const controls = (
    <>
      <button
        type="button"
        className={buttonClass}
        onClick={() => void call.toggleMic()}
        aria-label={call.isMuted ? "Unmute microphone" : "Mute microphone"}
      >
        {call.isMuted ? <MicOff size={18} /> : <Mic size={18} />}
      </button>
      <button
        type="button"
        className={buttonClass}
        onClick={() => void call.toggleCamera()}
        aria-label={call.isVideoOff ? "Enable camera" : "Disable camera"}
      >
        {call.isVideoOff ? <VideoOff size={18} /> : <Video size={18} />}
      </button>
    </>
  );

  if (ended)
    return (
      <div className="p-10 text-center text-white">
        <h1 className="text-xl mb-4">You left the meeting</h1>
        <Link href="/meetings" className={buttonClass}>
          Back to meetings
        </Link>
        <button
          className={`${buttonClass} ml-2`}
          onClick={() => window.location.reload()}
        >
          Rejoin
        </button>
      </div>
    );

  return (
    <section
      style={compact ? undefined : { minHeight: "calc(100dvh - var(--app-navbar-height, 0px))" }}
      className={`flex flex-col bg-neutral-950 text-neutral-100 ${compact ? "h-[min(80vh,700px)]" : ""}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4">
        <div>
          <h1 className="text-base font-semibold">SyncFlow · {roomId}</h1>
          <p className="text-xs text-neutral-400" role="status">
            {call.connected ? "Connected" : "Connecting to meeting server…"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {call.joined && (
            <span
              className={`${buttonClass} tabular-nums`}
              aria-label={`${call.participants.length} participants`}
            >
              <Users size={16} />
              {call.participants.length}
            </span>
          )}
          <button className={buttonClass} onClick={() => void copy()}>
            <Copy size={16} />
            {copied ? "Copied" : "Copy room link"}
          </button>
          {!compact && <Link className={buttonClass} href={`/workspaces/${roomId}`}>Access & sharing</Link>}
          {!compact && (
            <Link
              className={buttonClass}
              href={`/board?room=${encodeURIComponent(roomId)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Layout size={16} />
              Whiteboard
            </Link>
          )}
          {compact && (
            <button
              className={buttonClass}
              onClick={leave}
              aria-label="Close meeting"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </header>
      {(call.error || copyError) && (
        <p
          role="alert"
          className="bg-amber-400/10 px-4 py-3 text-sm text-amber-200"
        >
          {copyError || call.error}
        </p>
      )}
      {!call.joined ? (
        <form
          className="m-auto w-full max-w-xl space-y-5 p-6"
          onSubmit={(event) => {
            event.preventDefault();
            call.join(name);
          }}
        >
          <h2 className="text-2xl font-semibold">Ready to join?</h2>
          <VideoTile
            stream={call.preview}
            name={name.trim() || "You"}
            muted
            videoOff={call.isVideoOff}
          />
          <div className="flex justify-center gap-3">{controls}</div>
          <label className="block text-sm">
            Your name
            <input
              autoComplete="name"
              required
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-2 w-full rounded-xl border border-white/20 bg-neutral-900 px-4 py-3"
              placeholder="Enter your display name"
            />
          </label>
          <button
            disabled={!call.connected || !call.mediaReady || !name.trim()}
            className="w-full rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-black disabled:opacity-40"
          >
            {call.mediaReady
              ? "Join meeting"
              : "Preparing camera and microphone…"}
          </button>
          {!compact && (
            <Link
              className="block text-center text-sm text-neutral-400"
              href="/meetings"
            >
              Back to meetings
            </Link>
          )}
        </form>
      ) : (
        <>
          <div className="flex flex-1 min-h-0 flex-col md:flex-row">
            <div className="flex-1 overflow-y-auto p-4">
              <div
                className={`grid gap-3 ${call.participants.length > 1 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 max-w-4xl mx-auto"} ${call.participants.length > 4 ? "xl:grid-cols-3" : ""}`}
              >
                <VideoTile
                  stream={call.preview}
                  name={`${name} (You)${call.isMuted ? " · Muted" : ""}`}
                  muted
                  videoOff={call.isVideoOff && !call.sharing}
                />
                {call.participants
                  .filter((person) => person.id !== call.selfId)
                  .map((person) => (
                    <VideoTile
                      key={person.id}
                      name={`${person.name}${person.isMuted ? " · Muted" : ""}`}
                      stream={call.remoteStreams[person.id]}
                      videoOff={person.isVideoOff}
                      error={call.peerErrors[person.id]}
                    />
                  ))}
              </div>
              {call.participants.length < 2 && (
                <p className="mt-6 text-center text-sm text-neutral-400">
                  Share the invite link to bring others into this meeting.
                </p>
              )}
            </div>
            {chatOpen && (
              <aside
                className="flex flex-col w-full md:w-80 border-t md:border-t-0 md:border-l border-white/10 min-h-72 max-h-[65vh]"
                aria-label="Meeting chat"
              >
                <div className="flex justify-between items-center p-4 border-b border-white/10">
                  <h2>Meeting chat</h2>
                  <button
                    aria-label="Close chat"
                    onClick={() => {
                      setReadAt(lastMessage?.timestamp || 0);
                      setChatOpen(false);
                    }}
                  >
                    <X size={18} />
                  </button>
                </div>
                <div
                  className="flex-1 overflow-y-auto p-4 space-y-4"
                  role="log"
                  aria-live="polite"
                >
                  {call.messages.length === 0 && (
                    <p className="text-sm text-neutral-400">
                      Send the first message.
                    </p>
                  )}
                  {call.messages.map((message) => (
                    <div key={message.id}>
                      <div className="text-xs text-neutral-400">
                        {message.sender} ·{" "}
                        {new Date(message.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                        {message.text}
                      </p>
                    </div>
                  ))}
                  <div ref={bottom} />
                </div>
                <form
                  onSubmit={(event) => void send(event)}
                  className="flex gap-2 p-3 border-t border-white/10"
                >
                  <input
                    aria-label="Chat message"
                    maxLength={2000}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder="Message the meeting"
                    className="min-w-0 flex-1 rounded-lg bg-neutral-800 p-2 text-sm"
                  />
                  <button
                    className={buttonClass}
                    disabled={sending || !call.connected || !draft.trim()}
                  >
                    Send
                  </button>
                </form>
              </aside>
            )}
          </div>
          <footer className="flex flex-wrap justify-center gap-3 border-t border-white/10 p-4">
            {controls}
            <button
              className={buttonClass}
              onClick={() => void call.toggleSharing()}
              aria-label={call.sharing ? "Stop sharing screen" : "Share screen"}
            >
              <MonitorUp size={18} />
              <span className="hidden sm:inline">
                {call.sharing ? "Stop sharing" : "Share screen"}
              </span>
            </button>
            <button
              className={buttonClass}
              onClick={() => {
                setReadAt(lastMessage?.timestamp || 0);
                setChatOpen(!chatOpen);
              }}
              aria-expanded={chatOpen}
            >
              <MessageSquare size={18} />
              Chat
              {!chatOpen && unread > 0 && (
                <span className="rounded-full bg-emerald-400 text-black px-2">
                  {unread}
                </span>
              )}
            </button>
            <button
              className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm hover:bg-red-500"
              onClick={leave}
            >
              <PhoneOff size={18} />
              Leave
            </button>
          </footer>
        </>
      )}
    </section>
  );
}
