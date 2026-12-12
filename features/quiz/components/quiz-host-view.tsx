"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Eye, Flag, Pause, Play, Trophy, Users, UserX, Wifi, WifiOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CountdownTimer } from "@/components/game/countdown-timer";
import { Leaderboard } from "@/components/game/leaderboard";
import { ParticipantAvatar } from "@/components/game/participant-avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { toLeaderboardRows } from "@/features/lobby/rows";
import { useTicker } from "@/hooks/use-server-clock";
import { playSound } from "@/lib/sound";
import type { HostAction } from "@/lib/validation";
import type { HostRound, HostState, RoundWinner } from "@/types/game";
import { cn } from "@/utils/cn";
import { ANSWER_STYLES, AnswerShape } from "../answer-styles";
import { AnswerOption } from "./answer-option";
import { AutoNextCountdown } from "./auto-next-countdown";
import { QuestionCard } from "./question-card";

type Act = (a: HostAction) => Promise<unknown>;

/**
 * Projector view for a live quiz with full host control:
 * question → (auto/early) reveal with answer distribution → leaderboard → next.
 * Keyboard: Space/Enter/→ = primary action, P = pause/resume.
 */
export function QuizHostView({
  state,
  now,
  busy,
  act,
  removeParticipant,
}: {
  state: HostState;
  now: () => number;
  busy: HostAction | null;
  act: Act;
  removeParticipant: (id: string) => Promise<void>;
}) {
  const { session, round } = state;
  const paused = session.status === "paused";
  const [showPlayers, setShowPlayers] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const isLast = round ? round.number >= round.total : false;

  const primary: { action: HostAction; label: string } | null =
    session.phase === "question"
      ? { action: "close", label: "Show answer" }
      : session.phase === "reveal"
        ? { action: "leaderboard", label: "Show leaderboard" }
        : session.phase === "leaderboard"
          ? { action: "next", label: isLast ? "Final results" : "Next question" }
          : null;

  // Sound cues for the room.
  const cue = useRef<string | null>(null);
  useEffect(() => {
    if (!round) return;
    const key = `${session.phase}-${round.id}`;
    if (cue.current === key) return;
    cue.current = key;
    if (session.phase === "question") playSound("question");
    if (session.phase === "reveal") playSound("reveal");
    if (session.phase === "leaderboard") playSound("leaderboard");
  }, [session.phase, round]);

  // Keyboard shortcuts for presenters / clickers.
  const actRef = useRef({ primary, paused, busy, act });
  useEffect(() => {
    actRef.current = { primary, paused, busy, act };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName)) return;
      const { primary: p, paused: isPaused, busy: b, act: run } = actRef.current;
      if (b) return;
      if ((e.key === " " || e.key === "Enter" || e.key === "ArrowRight" || e.key === "PageDown") && p && !isPaused) {
        e.preventDefault();
        void run(p.action);
      } else if (e.key.toLowerCase() === "p") {
        void run(isPaused ? "resume" : "pause");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!round || !round.question) return null;

  const activePlayers = state.participants.filter((p) => p.status === "active");

  return (
    <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <AnimatePresence mode="wait">
        {session.phase === "question" ? (
          <motion.div key={`q-${round.id}`} className="flex flex-1 flex-col gap-6" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -24 }}>
            <QuestionStage round={round} now={now} paused={paused} answered={round.answer_count} players={activePlayers.length} />
          </motion.div>
        ) : session.phase === "reveal" ? (
          <motion.div key={`r-${round.id}`} className="flex flex-1 flex-col gap-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <RevealStage round={round} firstMode={session.settings.scoring_mode === "first_correct"} winner={state.round_winner} />
          </motion.div>
        ) : session.phase === "leaderboard" ? (
          <motion.div key={`l-${round.id}`} className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <h2 className="flex items-center gap-3 font-display text-4xl font-extrabold">
              <Trophy className="h-9 w-9 text-sun" aria-hidden /> Leaderboard
            </h2>
            <p className="text-white/60">
              After question {round.number} of {round.total}
            </p>
            <Leaderboard rows={toLeaderboardRows(state.leaderboard)} limit={10} />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {paused ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-ink/85 backdrop-blur-sm" role="status">
          <Pause className="h-16 w-16 text-sun" aria-hidden />
          <p className="font-display text-5xl font-extrabold">Paused</p>
          <Button size="xl" variant="sun" onClick={() => void act("resume")} loading={busy === "resume"}>
            <Play className="h-6 w-6" aria-hidden /> Resume
          </Button>
        </div>
      ) : null}

      <nav aria-label="Host controls" className="sticky bottom-0 z-20 -mx-4 mt-auto flex flex-wrap items-center gap-2 border-t border-white/10 bg-ink/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <Button variant="ghost-dark" size="sm" onClick={() => setShowPlayers(true)}>
          <Users className="h-4 w-4" aria-hidden /> {activePlayers.length} players
        </Button>
        {session.phase === "question" ? (
          <Button variant="ghost-dark" size="sm" onClick={() => void act(paused ? "resume" : "pause")} loading={busy === "pause" || busy === "resume"}>
            {paused ? <Play className="h-4 w-4" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />} {paused ? "Resume" : "Pause"}
          </Button>
        ) : null}
        <Button variant="ghost-dark" size="sm" onClick={() => setConfirmEnd(true)}>
          <Flag className="h-4 w-4" aria-hidden /> End game
        </Button>
        <div className="ml-auto flex items-center gap-3">
          <AutoNextCountdown
            at={session.auto_next_at}
            now={now}
            label={session.phase === "reveal" ? "Leaderboard" : isLast ? "Final results" : "Next question"}
            className="hidden sm:inline-flex"
          />
        {primary ? (
          <Button size="lg" variant="primary" onClick={() => void act(primary.action)} loading={busy === primary.action} disabled={paused}>
            {primary.action === "close" ? <Eye className="h-5 w-5" aria-hidden /> : null}
            {primary.label}
            {primary.action !== "close" ? <ChevronRight className="h-5 w-5" aria-hidden /> : null}
          </Button>
        ) : null}
        </div>
      </nav>

      <Modal open={showPlayers} onClose={() => setShowPlayers(false)} title={`Players (${activePlayers.length})`}>
        <ul className="max-h-[60vh] space-y-1.5 overflow-y-auto">
          {state.participants.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-ink/5">
              <ParticipantAvatar name={p.display_name} seed={p.avatar_seed} size="sm" dimmed={!p.connected} />
              <span className="min-w-0 flex-1 truncate font-semibold">
                {p.display_name}
                {p.status === "left" ? <span className="ml-2 text-xs text-muted">(left)</span> : null}
              </span>
              {session.phase === "question" ? (
                <span className={cn("text-xs font-bold", p.answered_current ? "text-leaf" : "text-muted")}>{p.answered_current ? "Answered" : "Thinking…"}</span>
              ) : null}
              {p.connected ? <Wifi className="h-4 w-4 text-leaf" aria-label="Connected" /> : <WifiOff className="h-4 w-4 text-muted" aria-label="Disconnected" />}
              <span className="w-16 text-right text-sm font-bold tabular">{p.score}</span>
              <button type="button" onClick={() => void removeParticipant(p.id)} className="rounded-lg p-1.5 text-muted hover:bg-berry/10 hover:text-berry" aria-label={`Remove ${p.display_name}`}>
                <UserX className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      </Modal>

      <ConfirmDialog
        open={confirmEnd}
        title="End the game now?"
        message="The current standings become the final results and everyone sees the winners screen."
        confirmLabel="End game"
        loading={busy === "end"}
        onConfirm={() => {
          void act("end").then(() => setConfirmEnd(false));
        }}
        onClose={() => setConfirmEnd(false)}
      />
    </div>
  );
}

function QuestionStage({ round, now, paused, answered, players }: { round: HostRound; now: () => number; paused: boolean; answered: number; players: number }) {
  const t = useTicker(now, !paused, 100);
  const startsIn = Date.parse(round.started_at) - t;
  const q = round.question!;

  if (startsIn > 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <p className="text-lg font-bold uppercase tracking-[0.25em] text-sun">
          Question {round.number} of {round.total}
        </p>
        <h2 className="max-w-4xl text-balance font-display text-4xl font-extrabold sm:text-6xl">{q.prompt}</h2>
        <motion.span key={Math.ceil(startsIn / 1000)} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="grid h-28 w-28 place-items-center rounded-full bg-harvest font-display text-6xl font-black text-ink">
          {Math.ceil(startsIn / 1000)}
        </motion.span>
      </div>
    );
  }

  return (
    <>
      <QuestionCard
        size="lg"
        number={round.number}
        total={round.total}
        prompt={q.prompt}
        imageUrl={q.image_url}
        points={q.points}
        timer={<CountdownTimer startedAt={round.started_at} endsAt={round.ends_at} now={t} pausedAt={round.paused_at} size={110} tone="light" tickSound />}
      />
      <div className="flex items-center justify-center gap-3" aria-live="polite">
        <span className="font-display text-5xl font-black tabular">{answered}</span>
        <span className="text-lg text-white/70">
          of {players} answered
          <span className="mt-1 block h-2 w-40 overflow-hidden rounded-full bg-white/10">
            <span className="block h-full bg-leaf transition-all" style={{ width: `${players ? (answered / players) * 100 : 0}%` }} />
          </span>
        </span>
      </div>
      <div className={`grid gap-3 ${q.options.length > 2 ? "md:grid-cols-2" : "md:grid-cols-2"}`}>
        {q.options.map((o) => (
          <AnswerOption key={o.index} index={o.index} label={o.label} size="lg" />
        ))}
      </div>
    </>
  );
}

function RevealStage({ round, firstMode, winner }: { round: HostRound; firstMode: boolean; winner: RoundWinner | null }) {
  const q = round.question!;
  const counts = new Map(round.distribution.map((d) => [d.index, d.count]));
  const max = Math.max(1, ...round.distribution.map((d) => d.count));
  const correctCount = q.options.filter((o) => o.is_correct).reduce((sum, o) => sum + (counts.get(o.index) ?? 0), 0);

  return (
    <>
      <QuestionCard size="lg" number={round.number} total={round.total} prompt={q.prompt} imageUrl={null} />
      {firstMode ? (
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 16 }}
          className="mx-auto flex items-center gap-4 rounded-3xl border-2 border-ink bg-sun px-6 py-3 text-ink shadow-pop"
          aria-live="polite"
        >
          {winner ? (
            <>
              <ParticipantAvatar name={winner.display_name} seed={winner.avatar_seed} size="lg" mood="happy" />
              <div className="text-left">
                <p className="font-display text-3xl font-extrabold">⚡ {winner.display_name} got it first!</p>
                <p className="font-semibold">
                  +{winner.points.toLocaleString()} points · {(winner.response_ms / 1000).toFixed(2)}s
                </p>
              </div>
            </>
          ) : (
            <p className="font-display text-2xl font-extrabold">Nobody got it right – no points this round</p>
          )}
        </motion.div>
      ) : null}
      <div className="mx-auto flex h-52 w-full max-w-3xl items-end justify-center gap-4 sm:gap-8" aria-label="Answer distribution">
        {q.options.map((o) => {
          const count = counts.get(o.index) ?? 0;
          const style = ANSWER_STYLES[o.index % 4];
          return (
            <div key={o.index} className="flex flex-1 flex-col items-center gap-2">
              <span className="font-display text-2xl font-extrabold tabular">{count}</span>
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: `${(count / max) * 150 + 8}px` }}
                transition={{ type: "spring", stiffness: 120, damping: 16 }}
                className={cn("w-full rounded-t-xl border-2 border-ink", style.bg, !o.is_correct && "opacity-40")}
              />
              <span className={cn("grid h-10 w-10 place-items-center rounded-xl border-2 border-ink", style.bg, style.text)}>
                <AnswerShape index={o.index} className="h-5 w-5" />
              </span>
            </div>
          );
        })}
      </div>
      <p className="text-center text-lg text-white/70" aria-live="polite">
        <span className="font-bold text-leaf">{correctCount}</span> got it right out of {round.answer_count} answers
      </p>
      <div className={`grid gap-3 ${q.options.length > 2 ? "md:grid-cols-2" : "md:grid-cols-2"}`}>
        {q.options.map((o) => (
          <AnswerOption key={o.index} index={o.index} label={o.label} size="lg" state={o.is_correct ? "correct" : "dimmed"} count={counts.get(o.index) ?? 0} />
        ))}
      </div>
    </>
  );
}
