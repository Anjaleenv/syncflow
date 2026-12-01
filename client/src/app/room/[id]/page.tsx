"use client";

import { useParams } from "next/navigation";
import MeetingExperience from "@/components/MeetingExperience";

export default function MeetingRoomPage() {
  const { id } = useParams<{ id: string }>();
  return <MeetingExperience key={id} roomId={id} />;
}
