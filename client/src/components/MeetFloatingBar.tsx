"use client";

import { useState } from "react";
import type { Socket } from "socket.io-client";
import { Video, Maximize2, Minimize2 } from "lucide-react";
import MeetingExperience from "./MeetingExperience";

export default function MeetFloatingBar({
  roomId = "main-room",
}: {
  socket?: Socket | null;
  roomId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 font-medium text-black shadow-xl"
      >
        <Video size={18} />
        Join board meeting
      </button>
    );
  return (
    <div
      className={`fixed z-50 overflow-hidden rounded-2xl border border-white/20 shadow-2xl bg-neutral-950 ${expanded ? "inset-4" : "bottom-4 right-4 w-[min(680px,calc(100vw-2rem))]"}`}
    >
      <div className="flex justify-end bg-neutral-900 p-2">
        <button
          aria-label={expanded ? "Shrink meeting" : "Expand meeting"}
          className="text-white"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
      <MeetingExperience
        roomId={roomId}
        compact
        onLeave={() => setOpen(false)}
      />
    </div>
  );
}
