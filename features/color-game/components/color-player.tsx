"use client";

import { Hourglass, Pause, Trophy } from "lucide-react";
import { CountdownTimer } from "@/components/game/countdown-timer";
import { Leaderboard } from "@/components/game/leaderboard";
import { Spinner } from "@/components/ui/spinner";
import { useTicker } from "@/hooks/use-server-clock";
import { ordinal } from "@/lib/leaderboard";
import type { ParticipantState } from "@/types/game";
import { MODE_INFO } from "../engine";
import { colorLeaderboardRows } from "../leaderboard-rows";
import { EXPIRE_GRACE_MS, useColorMultiplayer } from "../use-color-multiplayer";
import { ChallengeStage } from "./challenge-stage";
import { FeedbackFlash } from "./feedback-flash";
import { GameHud } from "./game-hud";
import { GameOverCard } from "./game-over-card";
import { LeadInCountdown } from "./lead-in-countdown";

/**
 * Player phone during a live Pick the Color competition (phase "playing").
 * The surrounding shell handles lobby, final results, removal and rejoining.
 */
export function ColorPlayer({
  sessionId,
  token,
  state,
  now,
  refresh,
}: {
  sessionId: string;
  token: string;
  state: ParticipantState;
  now: () => number;
  refresh: () => Promise<void>;
}) {
  const game = useColorMultiplayer({ sessionId, token, state, now, refresh });
  const mode = state.session.settings.mode ?? "reaction";
  const round = state.color?.round ?? null;
  const t = useTicker(now, Boolean(round) && !game.roundOver, 250);

  if (!round) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner className="h-8 w-8" label="Loading game" />
      </div>
    );
  }

  const header = (
    <div className="flex w-full max-w-xl items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-sun">{MODE_INFO[mode].title}</p>
        <p className="truncate text-sm text-white/70">
          {state.me.display_name} · <span className="font-semibold text-white">{ordinal(state.me.rank)}</span> of {state.session.participant_count}
        </p>
      </div>
      <CountdownTimer startedAt={round.started_at} endsAt={round.ends_at} pausedAt={round.paused_at} now={t} size={58} />
    </div>
  );

  if (!game.started) {
    return (
      <div className="flex flex-1 flex-col items-center gap-4 px-4 py-6">
        <div className="max-w-md text-center">
          <h2 className="font-display text-2xl font-extrabold">{MODE_INFO[mode].title}</h2>
          <p className="mt-2 text-white/75">{MODE_INFO[mode].howTo}</p>
        </div>
        <LeadInCountdown startsAt={game.startsAt} now={now} />
      </div>
    );
  }

  if (game.out || game.roundOver) {
    return (
      <div className="flex flex-1 flex-col items-center gap-6 px-4 py-6">
        {header}
        <GameOverCard
          title={game.roundOver ? "Time's up!" : "Out of lives"}
          subtitle={
            game.roundOver ? (
              "Tallying the final scores…"
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <Hourglass className="h-4 w-4" aria-hidden /> Others are still playing – watch the rankings!
              </span>
            )
          }
          stats={{
            score: game.hud.score,
            correct: state.me.correct_count,
            answered: state.me.answered_count,
            bestStreak: state.me.best_streak,
            level: game.hud.level,
          }}
        >
          <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-sun px-4 py-1.5 font-display font-extrabold text-ink">
            <Trophy className="h-4 w-4" aria-hidden /> Currently {ordinal(state.me.rank)}
          </p>
        </GameOverCard>
        <Leaderboard rows={colorLeaderboardRows(state.leaderboard)} highlightId={state.me.id} limit={5} title="Live rankings" className="max-w-md" showGains={false} />
      </div>
    );
  }

  return (
    <div className="relative flex flex-1 flex-col items-center gap-3 px-4 pb-6 pt-4 sm:px-6">
      {header}
      <GameHud stats={game.hud} className="max-w-xl" />
      <FeedbackFlash feedback={game.feedback} feedbackKey={game.challenge?.id ?? "none"} />
      {game.notice ? (
        <p role="status" className="rounded-full bg-sun/20 px-3 py-1 text-xs font-semibold text-sun">
          {game.notice}
        </p>
      ) : null}
      <div className="flex w-full flex-1 flex-col items-center justify-center">
        {game.challenge ? (
          <ChallengeStage
            challenge={game.challenge}
            now={now}
            locked={game.busy || game.feedback !== null || game.paused}
            feedback={game.feedback}
            onAnswer={game.submit}
            onExpire={game.expire}
            expireGraceMs={EXPIRE_GRACE_MS}
          />
        ) : (
          <Spinner className="h-8 w-8" label="Loading next challenge" />
        )}
      </div>

      {game.paused ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-3xl bg-ink/85 text-center backdrop-blur-sm" role="alert">
          <span className="grid h-16 w-16 place-items-center rounded-2xl bg-sun text-ink">
            <Pause className="h-8 w-8" aria-hidden />
          </span>
          <p className="font-display text-3xl font-extrabold">Paused</p>
          <p className="text-white/70">The host paused the game. Your clock is frozen.</p>
        </div>
      ) : null}
    </div>
  );
}
