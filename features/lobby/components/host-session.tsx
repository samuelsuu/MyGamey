"use client";

import { ArrowLeft, Maximize, Minimize } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ConnectionBadge } from "@/components/game/connection-badge";
import { SoundToggle } from "@/components/game/sound-toggle";
import { WaitingRoom } from "@/components/game/waiting-room";
import { Logo } from "@/components/layout/logo";
import { Badge, ErrorState } from "@/components/ui/feedback";
import { ConfirmDialog } from "@/components/ui/modal";
import { FullScreenLoader } from "@/components/ui/spinner";
import { ColorHostView } from "@/features/color-game/components/color-host-view";
import { MODE_INFO } from "@/features/color-game/engine";
import { QuizHostView } from "@/features/quiz/components/quiz-host-view";
import { formatPin } from "@/utils/format";
import { useHostSession } from "../use-host-session";
import { HostFinal } from "./host-final";

/** Host's projector screen: lobby → live game → results, for both games. */
export function HostSession({ sessionId }: { sessionId: string }) {
  const { state, error, busy, act, removeParticipant, refresh, clock, channelStatus } = useHostSession(sessionId);
  const [fullscreen, setFullscreen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  if (!state) {
    if (error) {
      return (
        <div className="stage flex min-h-dvh items-center justify-center p-6">
          <ErrorState dark title="Can't load this game" message={error.message} onRetry={() => void refresh()} />
        </div>
      );
    }
    return <FullScreenLoader dark label="Opening the game…" />;
  }

  const { session } = state;
  const gameLabel = session.game_type === "quiz" ? "Harvest Quiz Challenge" : `Pick the Color · ${MODE_INFO[session.settings.mode ?? "reaction"].title}`;
  const finished = session.status === "completed" || session.status === "cancelled";

  return (
    <div className="stage flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
        <Link href="/host" className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 hover:bg-white/20" aria-label="Back to dashboard">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <Logo dark href="/host" className="hidden md:inline-flex" />
        <div className="min-w-0 flex-1 md:text-center">
          <p className="truncate font-semibold">{session.title}</p>
          <p className="text-xs text-white/60">
            {gameLabel}
            {session.event_name ? ` · ${session.event_name}` : ""}
          </p>
        </div>
        {!finished && session.status !== "waiting" ? (
          <span className="rounded-xl bg-white/10 px-3 py-1.5 text-sm font-semibold">
            PIN <span className="font-display text-lg font-extrabold tabular">{formatPin(session.pin)}</span>
          </span>
        ) : null}
        <Badge tone={session.status === "active" ? "leaf" : session.status === "paused" ? "sun" : "dark"}>{session.status}</Badge>
        <ConnectionBadge status={channelStatus} className="hidden sm:inline-flex" />
        <SoundToggle dark />
        <button
          type="button"
          className="hidden h-10 w-10 place-items-center rounded-xl bg-white/10 hover:bg-white/20 sm:grid"
          aria-label={fullscreen ? "Exit full screen" : "Full screen"}
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}
        >
          {fullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
        </button>
      </header>

      <main id="main" className="flex flex-1 flex-col">
        {session.status === "waiting" ? (
          <>
            <WaitingRoom
              pin={session.pin}
              title={session.title}
              gameLabel={gameLabel}
              participants={state.participants}
              onStart={() => void act("start")}
              onRemove={(id) => void removeParticipant(id)}
              starting={busy === "start"}
            >
              {session.game_type === "color" ? (
                <p className="rounded-2xl bg-white/[0.06] px-5 py-4 text-white/80">
                  <span className="font-bold text-sun">How to play: </span>
                  {MODE_INFO[session.settings.mode ?? "reaction"].howTo} {session.settings.lives} lives · {session.settings.duration_seconds}s round.
                </p>
              ) : (
                <p className="rounded-2xl bg-white/[0.06] px-5 py-4 text-white/80">
                  <span className="font-bold text-sun">
                    {session.settings.total_questions} questions
                    {session.settings.time_limit_seconds ? ` · ${session.settings.time_limit_seconds}s each` : ""}.
                  </span>{" "}
                  {session.settings.scoring_mode === "first_correct"
                    ? "Be quick! Only the FIRST correct answer wins the points for each question."
                    : "Answer fast – correct answers earn more points the quicker you are."}
                </p>
              )}
            </WaitingRoom>
            <div className="mx-auto w-full max-w-6xl px-4 pb-8 sm:px-6">
              <button type="button" onClick={() => setConfirmCancel(true)} className="text-sm font-semibold text-white/50 underline underline-offset-4 hover:text-white">
                Cancel this lobby
              </button>
            </div>
          </>
        ) : finished ? (
          <HostFinal state={state} busy={busy} act={act} />
        ) : session.game_type === "quiz" ? (
          <QuizHostView state={state} now={clock.now} busy={busy} act={act} removeParticipant={removeParticipant} />
        ) : (
          <ColorHostView state={state} now={clock.now} busy={busy} act={act} removeParticipant={removeParticipant} />
        )}
      </main>

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this lobby?"
        message="Players in the lobby will be told the game was cancelled."
        confirmLabel="Cancel lobby"
        loading={busy === "end"}
        onConfirm={() => {
          void act("end").then(() => setConfirmCancel(false));
        }}
        onClose={() => setConfirmCancel(false)}
      />
    </div>
  );
}
