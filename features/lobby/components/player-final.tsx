"use client";

import { motion } from "framer-motion";
import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Leaderboard } from "@/components/game/leaderboard";
import { WinnerPodium } from "@/components/game/winner-podium";
import { Button, ButtonLink } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/http";
import { ordinal } from "@/lib/leaderboard";
import type { ParticipantState } from "@/types/game";
import { formatScore } from "@/utils/format";
import { playerApi } from "../player-api";
import { savePass } from "../player-storage";
import { toLeaderboardRows } from "../rows";

/** End of game on the player's phone: placement, podium, full ranking and "play again". */
export function PlayerFinal({ state }: { state: ParticipantState; token: string }) {
  const router = useRouter();
  const [joining, setJoining] = useState(false);
  const { session, me } = state;
  const rows = toLeaderboardRows(state.leaderboard);
  const cancelled = session.status === "cancelled";

  async function joinNext() {
    if (!session.next_session_pin) return;
    setJoining(true);
    try {
      const result = await playerApi.join(session.next_session_pin, me.display_name, me.avatar_seed);
      savePass({
        token: result.token,
        participantId: result.participantId,
        sessionId: result.sessionId,
        displayName: result.displayName,
        pin: session.next_session_pin,
        gameType: result.gameType,
        joinedAt: Date.now(),
      });
      router.push(`/play/${result.sessionId}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "name_taken") {
        router.push(`/join?pin=${session.next_session_pin}`);
        return;
      }
      toast.error(e instanceof Error ? e.message : "Couldn't join the next game");
      setJoining(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-8">
      {cancelled ? (
        <div className="rounded-3xl bg-white/10 p-6 text-center">
          <h1 className="font-display text-3xl font-extrabold">Game ended</h1>
          <p className="mt-2 text-white/70">The host closed this game. Thanks for playing!</p>
        </div>
      ) : (
        <>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-center">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-sun">Final results</p>
            <h1 className="mt-2 font-display text-4xl font-extrabold sm:text-5xl">
              {me.rank === 1 ? "You won! 🏆" : `You finished ${ordinal(me.rank)}`}
            </h1>
            <p className="mt-2 text-white/70">
              {formatScore(me.score)} points · {me.correct_count} correct · best streak {me.best_streak}
            </p>
          </motion.div>
          <WinnerPodium rows={rows} totalParticipants={session.participant_count} highlightId={me.id} />
          <Leaderboard rows={rows} highlightId={me.id} limit={10} showGains={false} title="Final ranking" />
        </>
      )}

      <div className="safe-bottom mt-auto flex flex-col gap-3 sm:flex-row sm:justify-center">
        {session.next_session_pin ? (
          <Button size="lg" variant="sun" onClick={() => void joinNext()} loading={joining}>
            <RotateCcw className="h-5 w-5" aria-hidden /> Join the next game
          </Button>
        ) : null}
        <ButtonLink href="/" size="lg" variant="ghost-dark">
          Back to home
        </ButtonLink>
      </div>
    </div>
  );
}
