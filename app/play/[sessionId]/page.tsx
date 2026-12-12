import type { Metadata } from "next";
import { PlayerGame } from "@/features/lobby/components/player-game";

export const metadata: Metadata = { title: "Playing" };

export default async function PlayPage({ params }: PageProps<"/play/[sessionId]">) {
  const { sessionId } = await params;
  return <PlayerGame sessionId={sessionId} />;
}
