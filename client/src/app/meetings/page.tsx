"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SERVER_URL } from "@/lib/config";
import ThemeToggle from "@/components/ThemeToggle";
import {
  Video,
  Plus,
  Calendar,
  CalendarPlus,
  Clock,
  Copy,
  Check,
  Layout,
  X,
  ArrowRight,
  Trash2,
} from "lucide-react";

interface ScheduledMeeting {
  id: string;
  title: string;
  date: string;
  time: string;
  createdAt: number;
  startsAt?: string;
}

type MeetingStatus =
  | { label: string; type: "live" }
  | { label: string; type: "upcoming" }
  | { label: string; type: "ended" };

export default function MeetingsPage() {
  const router = useRouter();
  const [meetings, setMeetings] = useState<ScheduledMeeting[]>([]);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function requestMeetings(path = "", options?: RequestInit) {
    const response = await fetch(`${SERVER_URL}/meetings${path}`, options);
    if (!response.ok)
      throw new Error("Could not update meetings. Please try again.");
    return response;
  }

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("schedule") !== "1") return;
    const timer = setTimeout(() => setShowScheduleModal(true), 0);
    return () => clearTimeout(timer);
  }, []);

  // Import legacy browser meetings once. Failed imports remain available for retry.
  useEffect(() => {
    let active = true;
    async function load() {
      let migrationError = "";
      try {
        const saved = localStorage.getItem("syncflow_meetings");
        if (saved) {
          const legacy: ScheduledMeeting[] = JSON.parse(saved);
          if (!Array.isArray(legacy))
            throw new Error("Saved browser meetings could not be read.");
          for (const meeting of legacy) {
            await requestMeetings("", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...meeting,
                startsAt:
                  meeting.startsAt ||
                  new Date(`${meeting.date}T${meeting.time}`).toISOString(),
              }),
            });
          }
          localStorage.removeItem("syncflow_meetings");
        }
      } catch {
        migrationError =
          "Some saved browser meetings could not be imported. Your browser copy is retained for retry.";
      }
      try {
        const response = await requestMeetings();
        const updated: ScheduledMeeting[] = await response.json();
        if (active) {
          setMeetings(updated);
          setError(migrationError);
        }
      } catch (error) {
        if (active)
          setError(
            error instanceof Error ? error.message : "Could not load meetings.",
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    const interval = setInterval(() => {
      setNow(Date.now());
      void load();
    }, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  // 1. Instant full-screen meet
  const handleStartInstantMeet = () => {
    const meetId = `meet-${crypto.randomUUID()}`;
    router.push(`/room/${meetId}`);
  };

  // 2. Schedule for future
  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !title.trim() || !date || !time) return;
    setSaving(true);
    setError("");

    const newMeeting: ScheduledMeeting = {
      id: `meet-${crypto.randomUUID()}`,
      title: title.trim(),
      date,
      time,
      createdAt: Date.now(),
      startsAt: new Date(`${date}T${time}`).toISOString(),
    };

    try {
      await requestMeetings("", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newMeeting),
      });
      setMeetings(await (await requestMeetings()).json());
      setTitle("");
      setDate("");
      setTime("");
      setShowScheduleModal(false);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not save meeting.",
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteMeeting = async (id: string) => {
    try {
      await requestMeetings(`/${encodeURIComponent(id)}`, { method: "DELETE" });
      setMeetings((previous) =>
        previous.filter((meeting) => meeting.id !== id),
      );
      setError("");
    } catch {
      setError("Could not delete meeting. Please try again.");
    }
  };

  const copyInviteLink = async (id: string) => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/room/${id}`,
      );
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError("Could not copy invite link. Please retry.");
    }
  };

  const getGoogleCalendarUrl = (m: ScheduledMeeting) => {
    const start = new Date(m.startsAt || `${m.date}T${m.time}`);
    if (isNaN(start.getTime())) return "#";
    const end = new Date(start.getTime() + 60 * 60 * 1000);

    const formatGCal = (d: Date) =>
      d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://syncflow-red.vercel.app";
    const roomUrl = `${origin}/room/${m.id}`;

    const params = new URLSearchParams({
      action: "TEMPLATE",
      text: m.title,
      dates: `${formatGCal(start)}/${formatGCal(end)}`,
      details: `Join SyncFlow Video Meeting:\n${roomUrl}`,
      location: roomUrl,
    });

    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  };

  const getMeetingStatus = (m: ScheduledMeeting): MeetingStatus => {
    const startMs = new Date(m.startsAt || `${m.date}T${m.time}`).getTime();
    if (isNaN(startMs)) return { label: "Scheduled", type: "upcoming" };

    const endMs = startMs + 60 * 60 * 1000;
    const diffMs = startMs - now;

    if (now >= startMs && now <= endMs) {
      return { label: "Happening Now", type: "live" };
    }
    if (now > endMs) {
      return { label: "Ended", type: "ended" };
    }

    const mins = Math.round(diffMs / 60000);
    if (mins < 60) {
      return { label: `Starts in ${mins}m`, type: "upcoming" };
    }
    const hours = Math.round(mins / 60);
    if (hours < 24) {
      return { label: `Starts in ${hours}h`, type: "upcoming" };
    }
    const days = Math.round(hours / 24);
    return { label: `In ${days}d`, type: "upcoming" };
  };

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex flex-col items-center justify-start p-6 sm:p-12 relative overflow-x-hidden transition-colors duration-200">
      {/* Background radial glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-emerald-500/10 dark:bg-emerald-500/5 blur-[120px] pointer-events-none rounded-full" />

      <div className="w-full max-w-3xl space-y-8 relative z-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-200 dark:border-white/10 pb-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 flex items-center justify-center rounded-xl bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 text-emerald-600 dark:text-emerald-400 shadow-xs">
              <Video className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-neutral-900 dark:text-white">
                SyncFlow Meetings
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Full-screen conferencing and scheduled video collaboration.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/" className="text-sm text-neutral-500 hover:text-emerald-600">Home</Link>
            <ThemeToggle />
            <button
              onClick={() => router.push("/board")}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white transition w-fit shadow-xs"
            >
              <Layout className="h-3.5 w-3.5 text-neutral-500 dark:text-neutral-400" />
              <span>Go to Whiteboard Canvas</span>
            </button>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-red-500/10 p-4 text-sm text-red-600 dark:text-red-300"
          >
            {error}
          </p>
        )}
        {loading && <p role="status">Loading meetings…</p>}
        {/* Primary Action Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Instant Meeting */}
          <button
            onClick={handleStartInstantMeet}
            className="group flex flex-col items-start p-6 rounded-2xl bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 hover:border-emerald-500/60 dark:hover:border-emerald-500/40 hover:shadow-md transition shadow-xs text-left"
          >
            <div className="h-10 w-10 flex items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition">
              <Plus className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-semibold text-neutral-900 dark:text-white text-base">
              Start Meet Now
            </h3>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Launch an instant, full-screen video meeting room with screen
              sharing and chat.
            </p>
            <div className="mt-4 flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium group-hover:translate-x-0.5 transition">
              <span>Start meeting</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </button>

          {/* Schedule Meeting */}
          <button
            onClick={() => setShowScheduleModal(true)}
            className="group flex flex-col items-start p-6 rounded-2xl bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 hover:border-blue-500/60 dark:hover:border-blue-500/40 hover:shadow-md transition shadow-xs text-left"
          >
            <div className="h-10 w-10 flex items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 group-hover:scale-105 transition">
              <Calendar className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-semibold text-neutral-900 dark:text-white text-base">
              Schedule for Later
            </h3>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Set a date and time, generate a persistent meeting link, and share
              with your team.
            </p>
            <div className="mt-4 flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-medium group-hover:translate-x-0.5 transition">
              <span>Schedule meeting</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </button>
        </div>

        {/* Scheduled Meetings Section */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Upcoming Scheduled Meetings ({meetings.length})
            </h2>
          </div>

          {meetings.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-neutral-300 dark:border-white/10 bg-white/50 dark:bg-neutral-900/40 flex flex-col items-center justify-center text-center">
              <Calendar className="h-8 w-8 text-neutral-400 dark:text-neutral-600 mb-2" />
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                No upcoming meetings scheduled.
              </p>
              <button
                onClick={() => setShowScheduleModal(true)}
                className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Schedule your first meeting
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {meetings.map((m) => {
                const status = getMeetingStatus(m);
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl bg-white dark:bg-neutral-900/70 border border-neutral-200 dark:border-white/5 hover:border-neutral-300 dark:hover:border-white/10 transition gap-4 shadow-xs ${
                      status.type === "ended" ? "opacity-65" : ""
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h4 className="text-sm font-medium text-neutral-900 dark:text-white">
                          {m.title}
                        </h4>

                        {status.type === "live" && (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            {status.label}
                          </span>
                        )}

                        {status.type === "upcoming" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                            {status.label}
                          </span>
                        )}

                        {status.type === "ended" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-neutral-200/70 dark:bg-white/5 text-neutral-500 dark:text-neutral-400">
                            {status.label}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-4 text-xs text-neutral-500 dark:text-neutral-400">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-neutral-400 dark:text-neutral-500" />
                          {new Date(
                            m.startsAt || `${m.date}T${m.time}`,
                          ).toLocaleDateString()}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3 text-neutral-400 dark:text-neutral-500" />
                          {new Date(
                            m.startsAt || `${m.date}T${m.time}`,
                          ).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <a
                        href={getGoogleCalendarUrl(m)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-xs font-medium text-blue-600 dark:text-blue-400 transition"
                        title="Add to Google Calendar"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        <span>Calendar</span>
                      </a>

                      <button
                        onClick={() => copyInviteLink(m.id)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-white/5 hover:bg-neutral-200 dark:hover:bg-white/10 text-xs font-medium text-neutral-700 dark:text-neutral-300 transition"
                        title="Copy meeting link"
                      >
                        {copiedId === m.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Copied!
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => router.push(`/room/${m.id}`)}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white transition shadow-sm"
                      >
                        Join Room
                      </button>

                      <button
                        onClick={() => deleteMeeting(m.id)}
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-red-500 dark:text-neutral-500 dark:hover:text-red-400 hover:bg-neutral-100 dark:hover:bg-white/5 transition"
                        title="Delete meeting"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Schedule Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-2xl relative space-y-5">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-white/10 pb-3">
              <h3 className="text-base font-semibold text-neutral-900 dark:text-white">
                Schedule Meeting
              </h3>
              <button
                aria-label="Close scheduler"
                onClick={() => setShowScheduleModal(false)}
                className="text-neutral-400 hover:text-neutral-700 dark:hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-500">
                {error}
              </p>
            )}
            <form onSubmit={handleScheduleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="meeting-title"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                >
                  Meeting Title
                </label>
                <input
                  id="meeting-title"
                  type="text"
                  maxLength={200}
                  required
                  placeholder="e.g. Architecture Sprint Review"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-emerald-500 transition placeholder:text-neutral-400 dark:placeholder:text-neutral-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="meeting-date"
                    className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                  >
                    Date
                  </label>
                  <input
                    id="meeting-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-emerald-500 transition"
                  />
                </div>
                <div>
                  <label
                    htmlFor="meeting-time"
                    className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                  >
                    Time
                  </label>
                  <input
                    id="meeting-time"
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-sm text-neutral-900 dark:text-white focus:outline-none focus:border-emerald-500 transition"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2 rounded-xl bg-neutral-100 dark:bg-white/5 hover:bg-neutral-200 dark:hover:bg-white/10 text-xs font-medium text-neutral-700 dark:text-neutral-300 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white transition shadow-sm"
                >
                  Save & Generate Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
