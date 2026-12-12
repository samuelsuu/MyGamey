import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SessionResultsView } from "@/features/leaderboard/components/session-results-view";
import { requireStaffPage } from "@/services/auth-service";
import { getSessionResults } from "@/services/host-service";

export const metadata: Metadata = { title: "Game results" };

export default async function SessionHistoryPage({ params }: PageProps<"/host/history/[sessionId]">) {
  const { sessionId } = await params;
  const staff = await requireStaffPage(`/host/history/${sessionId}`);
  const results = await getSessionResults(staff.supabase, sessionId);
  if (!results) notFound();
  return <SessionResultsView data={results} backHref="/host/history" />;
}
