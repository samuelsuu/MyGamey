"use client";

import { motion } from "framer-motion";
import { Flag, Pause, Play, UserX, Wifi, WifiOff } from "lucide-react";
import { useMemo, useState } from "react";
import { CountdownTimer } from "@/components/game/countdown-timer";
import { Leaderboard } from "@/components/game/leaderboard";
import { ParticipantAvatar } from "@/components/game/participant-avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/feedback";
import { ConfirmDialog } from "@/components/ui/modal";
import { useTicker } from "@/hooks/use-server-clock";
import type { HostAction } from "@/lib/validation";
import type { HostParticipant, HostState } from "@/types/game";
import { cn } from "@/utils/cn";
import { formatPin, formatScore } from "@/utils/format";
import { MODE_INFO } from "../engine";
import { colorLeaderboardRows } from "../leaderboard-rows";
import { LivesHearts } from "./game-hud";
import { LeadInCountdown } from "./lead-in-countdown";

/** Host big screen during a live Pick the Color competition. */
export function ColorHostView({
  state,
  now,
  busy,
  act,
  removeParticipant,
}: {
  state: HostState;
  now: () => number;
  busy: HostAction | null;
  act: (a: HostAction) => Promise<unknown>;
  removeParticipant: (id: string) => Promise<void>;
}) {
  const mode = state.session.settings.mode ?? "reaction";
  const maxLives = state.session.settings.lives ?? 3;
  const info = MODE_INFO[mode];
  const round = state.round;
  const paused = state.session.status === "paused";
  const t = useTicker(now, Boolean(round), 250);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<HostParticipant | null>(null);

  const players = useMemo(() => state.participants.filter((p) => p.status !== "removed"), [state.participants]);
  const stillPlaying = players.filter((p) => p.status === "active" && !p.finished && p.lives > 0).length;
  const out = players.length - stillPlaying;
  const inLeadIn = round ? t < Date.parse(round.started_at) : false;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-sun">Pick the Color · {info.title}</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">{state.session.title}</h1>
          <p className="mt-1 max-w-2xl text-white/70">{info.howTo}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="dark">PIN {formatPin(state.session.pin)}</Badge>
          {paused ? (
            <Button variant="sun" onClick={() => void act("resume")} loading={busy === "resume"}>
              <Play className="h-4 w-4" aria-hidden /> Resume
            </Button>
          ) : (
            <Button variant="ghost-dark" onClick={() => void act("pause")} loading={busy === "pause"} disabled={!round}>
              <Pause className="h-4 w-4" aria-hidden /> Pause
            </Button>
          )}
          <Button variant="danger" onClick={() => setConfirmEnd(true)} loading={busy === "end"}>
            <Flag className="h-4 w-4" aria-hidden /> End game
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <section className="flex flex-col gap-5" aria-label="Round status">
          <div className="flex flex-col items-center gap-4 rounded-[2rem] border-2 border-white/10 bg-white/[0.06] p-6">
            {round && inLeadIn ? (
              <LeadInCountdown startsAt={Date.parse(round.started_at)} now={now} label="Starting in…" />
            ) : round ? (
              <>
                <CountdownTimer startedAt={round.started_at} endsAt={round.ends_at} pausedAt={round.paused_at} now={t} size={200} tickSound />
                <p className="font-display text-xl font-extrabold">{paused ? "Paused" : "Time remaining"}</p>
              </>
            ) : (
              <p className="py-10 text-white/60">Waiting for the round to begin…</p>
            )}
          </div>
          <dl className="grid grid-cols-3 gap-3 text-center">
            {[
              { label: "Players", value: players.length },
              { label: "Still in", value: stillPlaying, tone: "text-leaf" },
              { label: "Out", value: out, tone: "text-berry" },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-white/[0.08] px-3 py-3">
                <dt className="text-xs font-bold uppercase tracking-wider text-white/60">{s.label}</dt>
                <dd className={cn("font-display text-3xl font-extrabold tabular", s.tone)}>{s.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <Leaderboard rows={colorLeaderboardRows(state.leaderboard)} limit={10} title="Live rankings" showGains={false} emptyLabel="Scores appear as players tap" />
      </div>

      <section aria-labelledby="progress-title">
        <h2 id="progress-title" className="mb-3 font-display text-xl font-extrabold">
          Player progress
        </h2>
        {players.length === 0 ? (
          <p className="rounded-2xl bg-white/5 px-4 py-8 text-center text-white/60">No players in this game.</p>
        ) : (
          <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {players.map((p) => {
              const isOut = p.finished || p.lives <= 0 || p.status !== "active";
              return (
                <motion.li
                  key={p.id}
                  layout
                  className={cn("group flex items-center gap-3 rounded-2xl border-2 border-white/10 bg-white/[0.06] p-3", isOut && "opacity-60")}
                >
                  <ParticipantAvatar name={p.display_name} seed={p.avatar_seed} size="md" dimmed={!p.connected} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-semibold">
                      <span className="truncate">{p.display_name}</span>
                      {p.connected ? (
                        <Wifi className="h-3.5 w-3.5 shrink-0 text-leaf" aria-label="Connected" />
                      ) : (
                        <WifiOff className="h-3.5 w-3.5 shrink-0 text-white/40" aria-label="Disconnected" />
                      )}
                    </p>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-white/70">
                      {isOut ? <Badge tone="berry">Out</Badge> : <LivesHearts lives={p.lives} maxLives={maxLives} size="sm" />}
                      <span>Lv {p.level}</span>
                    </div>
                  </div>
                  <span className="font-display text-lg font-extrabold tabular">{formatScore(p.score)}</span>
                  <button
                    type="button"
                    onClick={() => setConfirmRemove(p)}
                    className="rounded-lg p-1.5 text-white/40 opacity-60 hover:bg-berry hover:text-white focus-visible:opacity-100 group-hover:opacity-100"
                    aria-label={`Remove ${p.display_name}`}
                  >
                    <UserX className="h-4 w-4" />
                  </button>
                </motion.li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={confirmEnd}
        title="End the game now?"
        message="The round stops immediately and final rankings are shown to everyone."
        confirmLabel="End game"
        loading={busy === "end"}
        onClose={() => setConfirmEnd(false)}
        onConfirm={() => {
          void act("end").finally(() => setConfirmEnd(false));
        }}
      />
      <ConfirmDialog
        open={confirmRemove !== null}
        title={`Remove ${confirmRemove?.display_name ?? "player"}?`}
        message="They'll be taken out of the game and the rankings."
        confirmLabel="Remove"
        onClose={() => setConfirmRemove(null)}
        onConfirm={() => {
          const target = confirmRemove;
          setConfirmRemove(null);
          if (target) void removeParticipant(target.id);
        }}
      />
    </div>
  );
}
