import { redirect } from "next/navigation";
import LandingPage from "@/components/LandingPage";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ room?: string | string[] }>;
}) {
  const { room } = await searchParams;
  if (typeof room === "string")
    redirect(`/board?room=${encodeURIComponent(room)}`);
  return <LandingPage />;
}
