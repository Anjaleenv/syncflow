"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import ThemeToggle from "@/components/ThemeToggle";
import { 
  Video, 
  Plus, 
  Calendar, 
  Clock, 
  Copy, 
  Check, 
  Layout, 
  X, 
  ArrowRight,
  Trash2
} from "lucide-react";

interface ScheduledMeeting {
  id: string;
  title: string;
  date: string;
  time: string;
  createdAt: number;
}

export default function MeetingsPage() {
  const router = useRouter();
  const [meetings, setMeetings] = useState<ScheduledMeeting[]>([]);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Load saved meetings from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("syncflow_meetings");
    if (saved) {
      try {
        setMeetings(JSON.parse(saved));
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  const saveMeetings = (updated: ScheduledMeeting[]) => {
    setMeetings(updated);
    localStorage.setItem("syncflow_meetings", JSON.stringify(updated));
  };

  // 1. Instant full-screen meet
  const handleStartInstantMeet = () => {
    const meetId = `meet-${Math.random().toString(36).substring(2, 9)}`;
    router.push(`/room/${meetId}`);
  };

  // 2. Schedule for future
  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date || !time) return;

    const newMeeting: ScheduledMeeting = {
      id: `meet-${Math.random().toString(36).substring(2, 9)}`,
      title: title.trim(),
      date,
      time,
      createdAt: Date.now(),
    };

    const updated = [newMeeting, ...meetings];
    saveMeetings(updated);
    setTitle("");
    setDate("");
    setTime("");
    setShowScheduleModal(false);
  };

  const deleteMeeting = (id: string) => {
    const updated = meetings.filter((m) => m.id !== id);
    saveMeetings(updated);
  };

  const copyInviteLink = (id: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const inviteUrl = `${origin}/room/${id}`;
    navigator.clipboard.writeText(inviteUrl);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col items-center justify-start p-6 sm:p-12 relative overflow-x-hidden">
      {/* Background radial glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-emerald-500/5 blur-[120px] pointer-events-none rounded-full" />

      <div className="w-full max-w-3xl space-y-8 relative z-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 text-emerald-400">
              <Video className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white">SyncFlow Meetings</h1>
              <p className="text-xs text-neutral-400">
                Full-screen conferencing and scheduled video collaboration.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <button
              onClick={() => router.push("/")}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 text-xs text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white transition w-fit"
            >
              <Layout className="h-3.5 w-3.5" />
              <span>Go to Whiteboard Canvas</span>
            </button>
          </div>
        </div>

        {/* Primary Action Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Instant Meeting */}
          <button
            onClick={handleStartInstantMeet}
            className="group flex flex-col items-start p-6 rounded-2xl bg-neutral-900/80 border border-neutral-800 hover:border-emerald-500/40 hover:bg-neutral-900 transition shadow-lg text-left"
          >
            <div className="h-10 w-10 flex items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 group-hover:scale-105 transition">
              <Plus className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-medium text-white text-base">Start Meet Now</h3>
            <p className="mt-1 text-xs text-neutral-400 leading-relaxed">
              Launch an instant, full-screen video meeting room with screen sharing and chat.
            </p>
            <div className="mt-4 flex items-center gap-1.5 text-xs text-emerald-400 font-medium group-hover:translate-x-0.5 transition">
              <span>Start meeting</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </button>

          {/* Schedule Meeting */}
          <button
            onClick={() => setShowScheduleModal(true)}
            className="group flex flex-col items-start p-6 rounded-2xl bg-neutral-900/80 border border-neutral-800 hover:border-blue-500/40 hover:bg-neutral-900 transition shadow-lg text-left"
          >
            <div className="h-10 w-10 flex items-center justify-center rounded-xl bg-blue-500/10 text-blue-400 group-hover:scale-105 transition">
              <Calendar className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-medium text-white text-base">Schedule for Later</h3>
            <p className="mt-1 text-xs text-neutral-400 leading-relaxed">
              Set a date and time, generate a persistent meeting link, and share with your team.
            </p>
            <div className="mt-4 flex items-center gap-1.5 text-xs text-blue-400 font-medium group-hover:translate-x-0.5 transition">
              <span>Schedule meeting</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </button>
        </div>

        {/* Scheduled Meetings Section */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
              Upcoming Scheduled Meetings ({meetings.length})
            </h2>
          </div>

          {meetings.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-white/10 bg-neutral-900/40 flex flex-col items-center justify-center text-center">
              <Calendar className="h-8 w-8 text-neutral-600 mb-2" />
              <p className="text-xs text-neutral-400">No upcoming meetings scheduled.</p>
              <button
                onClick={() => setShowScheduleModal(true)}
                className="mt-3 text-xs text-emerald-400 hover:underline"
              >
                Schedule your first meeting
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {meetings.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl bg-neutral-900/70 border border-white/5 hover:border-white/10 transition gap-4"
                >
                  <div className="space-y-1">
                    <h4 className="text-sm font-medium text-white">{m.title}</h4>
                    <div className="flex items-center gap-4 text-xs text-neutral-400">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-neutral-500" />
                        {m.date}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3 text-neutral-500" />
                        {m.time}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => copyInviteLink(m.id)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-neutral-300 transition"
                      title="Copy meeting link"
                    >
                      {copiedId === m.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span className="text-emerald-400">Copied!</span>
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
                      className="p-1.5 rounded-lg text-neutral-500 hover:text-red-400 hover:bg-white/5 transition"
                      title="Delete meeting"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Schedule Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-2xl relative space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-semibold text-white">Schedule Meeting</h3>
              <button
                onClick={() => setShowScheduleModal(false)}
                className="text-neutral-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">
                  Meeting Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Architecture Sprint Review"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-sm text-white focus:outline-none focus:border-emerald-500 transition placeholder:text-neutral-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-sm text-white focus:outline-none focus:border-emerald-500 transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">
                    Time
                  </label>
                  <input
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-sm text-white focus:outline-none focus:border-emerald-500 transition"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-neutral-300 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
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
