"use client";

import { DoorOpen, LogOut, UserX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ConnectionBadge } from "@/components/game/connection-badge";
import { ParticipantAvatar } from "@/components/game/participant-avatar";
import { SoundToggle } from "@/components/game/sound-toggle";
import { PlayerWaiting } from "@/components/game/waiting-room";
import { ButtonLink } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/feedback";
import { ConfirmDialog } from "@/components/ui/modal";
import { FullScreenLoader } from "@/components/ui/spinner";
import { ColorPlayer } from "@/features/color-game/components/color-player";
import { QuizPlayer } from "@/features/quiz/components/quiz-player";
import { formatScore } from "@/utils/format";
import { playerApi } from "../player-api";
import { clearPass } from "../player-storage";
import { usePlayerSession } from "../use-player-session";
import { PlayerFinal } from "./player-final";

/**
 * Player shell: identity/reconnection, connection state, top bar, and routing between the
 * lobby, the active game (quiz or colour) and the final results.
 */
export function PlayerGame({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { pass, state, setState, error, refresh, clock, channelStatus } = usePlayerSession(sessionId);
  const [leaving, setLeaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const invalidPass = error && (error.code === "invalid_token" || error.code === "participant_not_found");
  useEffect(() => {
    if (invalidPass) clearPass(sessionId);
  }, [invalidPass, sessionId]);

  if (pass === undefined) return <FullScreenLoader dark label="Loading your game…" />;

  if (pass === null || invalidPass) {
    return (
      <StageMessage
        icon={<DoorOpen className="h-10 w-10 text-sun" aria-hidden />}
        title="You're not in this game yet"
        body="Your game pass for this session isn't on this device. Join with the game PIN to get in."
        action={<ButtonLink href="/join" size="lg">Join a game</ButtonLink>}
      />
    );
  }

  if (!state) {
    if (error) {
      return (
        <div className="stage flex min-h-dvh items-center justify-center p-6">
          <ErrorState dark title="Can't reach the game" message={error.message} onRetry={() => void refresh()} />
        </div>
      );
    }
    return <FullScreenLoader dark label="Connecting to the game…" />;
  }

  if (state.me.status === "removed") {
    return (
      <StageMessage
        icon={<UserX className="h-10 w-10 text-berry" aria-hidden />}
        title="You've been removed"
        body="The host removed you from this game."
        action={<ButtonLink href="/join" size="lg" variant="outline">Join another game</ButtonLink>}
      />
    );
  }

  const { session, me } = state;
  const finished = session.status === "completed" || session.status === "cancelled";
  const inGame = session.status === "active" || session.status === "paused";

  async function leave() {
    if (!pass) return;
    setLeaving(true);
    try {
      await playerApi.leave(sessionId, pass.token);
    } catch {
      // Leaving locally is what matters to the player.
    }
    clearPass(sessionId);
    router.push("/");
  }

  return (
    <div className="stage flex min-h-dvh flex-col">
      <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <ParticipantAvatar name={me.display_name} seed={me.avatar_seed} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{me.display_name}</p>
          <p className="truncate text-xs text-white/60">{session.title}</p>
        </div>
        {session.status !== "waiting" ? (
          <span className="rounded-xl bg-white/10 px-3 py-1.5 font-display text-lg font-extrabold tabular" aria-label={`Score ${me.score}`}>
            {formatScore(me.score)}
          </span>
        ) : null}
        <ConnectionBadge status={channelStatus} className="hidden sm:inline-flex" />
        <SoundToggle dark />
        {!finished ? (
          <button
            type="button"
            onClick={() => setConfirmLeave(true)}
            className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 hover:bg-white/20"
            aria-label="Leave game"
          >
            <LogOut className="h-5 w-5" />
          </button>
        ) : null}
      </header>
      {channelStatus === "offline" || error?.code === "network_error" ? (
        <p role="status" className="bg-sun px-4 py-1.5 text-center text-sm font-semibold text-ink">
          Reconnecting… your score is safe.
        </p>
      ) : null}

      <main id="main" className="flex flex-1 flex-col">
        {session.status === "waiting" ? (
          <PlayerWaiting name={me.display_name} seed={me.avatar_seed} title={session.title} playerCount={session.participant_count} />
        ) : finished ? (
          <PlayerFinal state={state} token={pass.token} />
        ) : inGame && session.game_type === "quiz" ? (
          <QuizPlayer
            sessionId={sessionId}
            token={pass.token}
            state={state}
            now={clock.now}
            refresh={refresh}
            onAnswered={(optionIndex) =>
              setState((s) => (s && s.round ? { ...s, round: { ...s.round, my_answer: { option_index: optionIndex } } } : s))
            }
          />
        ) : inGame && session.game_type === "color" && session.phase === "playing" ? (
          <ColorPlayer sessionId={sessionId} token={pass.token} state={state} now={clock.now} refresh={refresh} />
        ) : (
          <FullScreenLoader dark label="Getting ready…" />
        )}
      </main>

      <ConfirmDialog
        open={confirmLeave}
        title="Leave this game?"
        message="Your points so far stay on the leaderboard, but you won't be able to answer any more questions."
        confirmLabel="Leave game"
        loading={leaving}
        onConfirm={() => void leave()}
        onClose={() => setConfirmLeave(false)}
      />
    </div>
  );
}

function StageMessage({ icon, title, body, action }: { icon: React.ReactNode; title: string; body: string; action?: React.ReactNode }) {
  return (
    <main id="main" className="stage flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      {icon}
      <h1 className="font-display text-3xl font-extrabold">{title}</h1>
      <p className="max-w-sm text-white/70">{body}</p>
      {action}
      <Link href="/" className="text-sm font-semibold text-white/60 underline underline-offset-4">
        Back to home
      </Link>
    </main>
  );
}

