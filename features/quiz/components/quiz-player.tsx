"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Flame, Hourglass, Pause } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CountdownTimer } from "@/components/game/countdown-timer";
import { Leaderboard } from "@/components/game/leaderboard";
import { ParticipantAvatar } from "@/components/game/participant-avatar";
import { ScoreDisplay } from "@/components/game/score-display";
import { toast } from "@/components/ui/toast";
import { useTicker } from "@/hooks/use-server-clock";
import { playerApi } from "@/features/lobby/player-api";
import { toLeaderboardRows } from "@/features/lobby/rows";
import { ApiError } from "@/lib/http";
import { gapToNext, ordinal } from "@/lib/leaderboard";
import { playSound } from "@/lib/sound";
import type { ParticipantState, PlayerRound } from "@/types/game";
import { formatScore } from "@/utils/format";
import { ANSWER_STYLES } from "../answer-styles";
import { AnswerOption } from "./answer-option";
import { AutoNextCountdown } from "./auto-next-countdown";
import { QuestionCard } from "./question-card";

/** The quiz on a player's phone, driven entirely by the server snapshot. */
export function QuizPlayer({
  sessionId,
  token,
  state,
  now,
  refresh,
  onAnswered,
}: {
  sessionId: string;
  token: string;
  state: ParticipantState;
  now: () => number;
  refresh: () => Promise<void>;
  onAnswered: (optionIndex: number) => void;
}) {
  const round = state.round;
  const phase = state.session.phase;
  const paused = state.session.status === "paused";

  // Sound cues on transitions (once per round).
  const announced = useRef<string | null>(null);
  useEffect(() => {
    if (!round) return;
    if (phase === "question" && announced.current !== `q-${round.id}`) {
      announced.current = `q-${round.id}`;
      playSound("question");
    }
    if (phase === "reveal" && round.reveal && announced.current !== `r-${round.id}`) {
      announced.current = `r-${round.id}`;
      playSound(round.reveal.my_result?.is_correct ? "correct" : "wrong");
    }
    if (phase === "leaderboard" && announced.current !== `l-${round.id}`) {
      announced.current = `l-${round.id}`;
      playSound("leaderboard");
    }
  }, [phase, round]);

  if (!round) return null;

  return (
    <div className="relative mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-5">
      <AnimatePresence mode="wait">
        {phase === "question" ? (
          <motion.div key={`q-${round.id}`} className="flex flex-1 flex-col" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }}>
            <QuestionPhase sessionId={sessionId} token={token} round={round} now={now} refresh={refresh} onAnswered={onAnswered} paused={paused} />
          </motion.div>
        ) : phase === "reveal" ? (
          <motion.div key={`r-${round.id}`} className="flex flex-1 flex-col" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
            <RevealPhase state={state} round={round} />
          </motion.div>
        ) : phase === "leaderboard" ? (
          <motion.div key={`l-${round.id}`} className="flex flex-1 flex-col" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <StandingsPhase state={state} />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {(phase === "reveal" || phase === "leaderboard") && !paused ? (
        <div className="mt-4 flex justify-center">
          <AutoNextCountdown
            at={state.session.auto_next_at}
            now={now}
            label={phase === "reveal" ? "Leaderboard" : round.number >= round.total ? "Final results" : "Next question"}
          />
        </div>
      ) : null}

      {paused ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-ink/85 text-center backdrop-blur-sm" role="status">
          <Pause className="h-12 w-12 text-sun" aria-hidden />
          <p className="font-display text-3xl font-extrabold">Paused</p>
          <p className="text-white/70">The host paused the game. Hang tight!</p>
        </div>
      ) : null}
    </div>
  );
}

function QuestionPhase({
  sessionId,
  token,
  round,
  now,
  refresh,
  onAnswered,
  paused,
}: {
  sessionId: string;
  token: string;
  round: PlayerRound;
  now: () => number;
  refresh: () => Promise<void>;
  onAnswered: (optionIndex: number) => void;
  paused: boolean;
}) {
  const t = useTicker(now, !paused && !round.closed, 100);
  const startsIn = Date.parse(round.started_at) - t;
  const ended = t >= Date.parse(round.ends_at);
  const [pending, setPending] = useState<number | null>(null);
  const answered = round.my_answer?.option_index ?? pending;

  const lastCount = useRef<number | null>(null);
  useEffect(() => {
    if (startsIn <= 0) return;
    const s = Math.ceil(startsIn / 1000);
    if (lastCount.current !== s) {
      lastCount.current = s;
      playSound("countdown");
    }
  }, [startsIn]);

  async function choose(index: number) {
    if (answered !== null || pending !== null) return;
    setPending(index);
    playSound("tap");
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(15);
    try {
      await playerApi.answer(sessionId, token, round.id, index);
      onAnswered(index);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "internal_error";
      if (code === "already_answered") {
        await refresh();
      } else if (code === "network_error") {
        // One retry: the server deduplicates, so a retried submit can never double-count.
        try {
          await playerApi.answer(sessionId, token, round.id, index);
          onAnswered(index);
          return;
        } catch {
          setPending(null);
          toast.error("Connection lost – your answer wasn't sent. Try again!");
        }
      } else {
        setPending(null);
        toast.error(e instanceof Error ? e.message : "Couldn't submit your answer");
        await refresh();
      }
    }
  }

  if (startsIn > 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-sun">
          Question {round.number} of {round.total}
        </p>
        <h2 className="text-balance font-display text-3xl font-extrabold sm:text-4xl">{round.prompt}</h2>
        <motion.span
          key={Math.ceil(startsIn / 1000)}
          initial={{ scale: 1.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="grid h-24 w-24 place-items-center rounded-full bg-harvest font-display text-5xl font-black text-ink"
          aria-live="assertive"
        >
          {Math.ceil(startsIn / 1000)}
        </motion.span>
        <p className="text-white/60">Get ready…</p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <QuestionCard
        number={round.number}
        total={round.total}
        prompt={round.prompt}
        imageUrl={round.image_url}
        points={round.points}
        timer={<CountdownTimer startedAt={round.started_at} endsAt={round.ends_at} now={t} pausedAt={round.paused_at} size={64} tone="light" tickSound={answered === null} />}
      />
      {answered !== null ? (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex flex-1 flex-col items-center justify-center gap-4 text-center" role="status">
          <div className={`grid h-20 w-20 place-items-center rounded-3xl border-2 border-ink ${ANSWER_STYLES[answered % 4].bg}`}>
            <Hourglass className="h-9 w-9 animate-pulse text-white" aria-hidden />
          </div>
          <p className="font-display text-2xl font-extrabold">Answer locked in!</p>
          <p className="text-white/70">
            You chose <span className="font-bold text-white">{round.options.find((o) => o.index === answered)?.label}</span>. Waiting for everyone else…
          </p>
        </motion.div>
      ) : ended ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center" role="status">
          <p className="font-display text-3xl font-extrabold">Time&apos;s up!</p>
          <p className="text-white/70">Revealing the answer…</p>
        </div>
      ) : (
        <div className={`grid flex-1 content-start gap-3 ${round.options.length > 2 ? "sm:grid-cols-2" : ""}`} role="group" aria-label="Answer options">
          {round.options.map((o) => (
            <AnswerOption key={o.index} index={o.index} label={o.label} onSelect={(i) => void choose(i)} disabled={paused || pending !== null} />
          ))}
        </div>
      )}
    </div>
  );
}

function RevealPhase({ state, round }: { state: ParticipantState; round: PlayerRound }) {
  const result = round.reveal?.my_result ?? null;
  const correctLabels = round.options.filter((o) => round.reveal?.correct_indices.includes(o.index)).map((o) => o.label);
  const correct = result?.is_correct ?? false;
  const firstMode = state.session.scoring_mode === "first_correct";
  const winner = state.round_winner;
  const iWon = firstMode && winner?.participant_id === state.me.id;
  const beaten = firstMode && correct && !iWon;
  const headline = iWon ? "You got it first! ⚡" : beaten ? "Correct – but too slow!" : correct ? "Correct!" : result ? "Not this time" : "No answer";
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center" role="status" aria-live="polite">
      <ParticipantAvatar name={state.me.display_name} seed={state.me.avatar_seed} size="lg" mood={correct ? "happy" : result ? "sad" : "wow"} />
      <motion.div
        initial={{ scale: 0.4, rotate: -10 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 14 }}
        className={`grid h-28 w-28 place-items-center rounded-[2rem] border-2 border-ink text-6xl ${correct ? "bg-leaf" : "bg-berry"}`}
        aria-hidden
      >
        {correct ? "✓" : result ? "✗" : "⏱"}
      </motion.div>
      <div>
        <h2 className="font-display text-4xl font-extrabold">{headline}</h2>
        {result && correct && result.points > 0 ? <p className="mt-1 text-xl font-bold text-leaf">+{formatScore(result.points)} points</p> : null}
        {firstMode && winner && !iWon ? (
          <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-sun px-3 py-1 font-bold text-ink">
            <ParticipantAvatar name={winner.display_name} seed={winner.avatar_seed} size="xs" animated={false} /> {winner.display_name} got it first
          </p>
        ) : null}
        {firstMode && !winner ? <p className="mt-2 text-white/70">Nobody got this one – no points awarded.</p> : null}
        <p className="mt-2 text-white/70">
          The answer was <span className="font-bold text-white">{correctLabels.join(" / ")}</span>
        </p>
      </div>
      {correct && state.me.streak >= 2 ? (
        <p className="inline-flex items-center gap-2 rounded-full bg-harvest px-4 py-2 font-bold text-ink">
          <Flame className="h-5 w-5" aria-hidden /> {state.me.streak} in a row!
        </p>
      ) : null}
      <div className="flex items-center gap-6 rounded-3xl bg-white/10 px-6 py-4">
        <ScoreDisplay score={state.me.score} gain={correct ? result?.points : 0} />
        <div className="text-left">
          <span className="text-[11px] font-bold uppercase tracking-widest opacity-70">Rank</span>
          <p className="font-display text-3xl font-extrabold">{ordinal(state.me.rank)}</p>
        </div>
      </div>
    </div>
  );
}

function StandingsPhase({ state }: { state: ParticipantState }) {
  const rows = toLeaderboardRows(state.leaderboard);
  const gap = gapToNext(rows, state.me.id);
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="text-center">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-sun">You&apos;re in</p>
        <p className="font-display text-5xl font-extrabold">{ordinal(state.me.rank)} place</p>
        <p className="mt-1 text-white/70">
          {gap ? `${formatScore(gap)} points behind the next player – keep going!` : state.me.rank === 1 ? "You're leading the pack!" : "Every point counts!"}
        </p>
      </div>
      <Leaderboard rows={rows} highlightId={state.me.id} limit={5} />
    </div>
  );
}
