"use client";

import { BarChart3, LayoutDashboard, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { Leaderboard } from "@/components/game/leaderboard";
import { WinnerPodium } from "@/components/game/winner-podium";
import { Button, ButtonLink } from "@/components/ui/button";
import type { HostAction } from "@/lib/validation";
import type { HostState } from "@/types/game";
import { toLeaderboardRows } from "../rows";

/** Winner celebration on the big screen plus "play again" (same quiz/settings, new PIN). */
export function HostFinal({ state, busy, act }: { state: HostState; busy: HostAction | null; act: (a: HostAction) => Promise<{ nextSessionId?: string } | null> }) {
  const router = useRouter();
  const { session } = state;
  const rows = toLeaderboardRows(state.leaderboard);
  const cancelled = session.status === "cancelled";
  const players = state.participants.length;

  async function playAgain() {
    const result = await act("restart");
    if (result?.nextSessionId) router.push(`/host/sessions/${result.nextSessionId}`);
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
      {cancelled ? (
        <div className="rounded-3xl bg-white/10 p-8 text-center">
          <h1 className="font-display text-4xl font-extrabold">Game cancelled</h1>
          <p className="mt-2 text-white/70">No final standings were recorded for this session.</p>
        </div>
      ) : (
        <>
          <div className="text-center">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-sun">And the winner is…</p>
            <h1 className="mt-1 font-display text-5xl font-extrabold sm:text-6xl">{rows[0]?.name ?? "—"}</h1>
          </div>
          <WinnerPodium rows={rows} totalParticipants={players} />
          <Leaderboard rows={rows} limit={50} showGains={false} title="Complete ranking" />
        </>
      )}
      <div className="flex flex-wrap justify-center gap-3 pb-6">
        {session.next_session_id ? (
          <ButtonLink href={`/host/sessions/${session.next_session_id}`} size="lg" variant="sun">
            <RotateCcw className="h-5 w-5" aria-hidden /> Go to the new lobby
          </ButtonLink>
        ) : (
          <Button size="lg" variant="sun" onClick={() => void playAgain()} loading={busy === "restart"}>
            <RotateCcw className="h-5 w-5" aria-hidden /> Play again
          </Button>
        )}
        {!cancelled ? (
          <ButtonLink href={`/host/history/${session.id}`} size="lg" variant="ghost-dark">
            <BarChart3 className="h-5 w-5" aria-hidden /> Full results
          </ButtonLink>
        ) : null}
        <ButtonLink href="/host" size="lg" variant="ghost-dark">
          <LayoutDashboard className="h-5 w-5" aria-hidden /> Dashboard
        </ButtonLink>
      </div>
    </div>
  );
}
