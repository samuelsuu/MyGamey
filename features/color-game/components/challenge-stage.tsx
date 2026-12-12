"use client";

import { useCallback, useEffect, useRef } from "react";
import type { ColorTileState } from "@/components/game/color-tile";
import { useTicker } from "@/hooks/use-server-clock";
import { playSound } from "@/lib/sound";
import type { ChallengeSelection, ColorKey } from "../engine";
import type { ActiveChallenge, ChallengeFeedback } from "../types";
import { ChallengeTimer } from "./challenge-timer";
import { InstructionBanner } from "./instruction-banner";
import { MemoryBoard } from "./memory-board";
import { TilesGrid } from "./tiles-grid";

/**
 * Renders one challenge in any mode and reports exactly one outcome: an answer (onAnswer)
 * or a timeout (onExpire). Shared by practice and multiplayer – it owns no scoring logic.
 */
export function ChallengeStage({
  challenge,
  now,
  locked,
  feedback,
  onAnswer,
  onExpire,
  expireGraceMs = 0,
}: {
  challenge: ActiveChallenge;
  now: () => number;
  /** True while a submission is in flight or feedback is showing. */
  locked: boolean;
  feedback: ChallengeFeedback | null;
  onAnswer: (selection: ChallengeSelection) => void;
  onExpire: () => void;
  /** Extra wait after the window closes before reporting a timeout (server grace). */
  expireGraceMs?: number;
}) {
  const t = useTicker(now, !locked, 80);
  const answered = useRef<string | null>(null);
  const expired = useRef<string | null>(null);

  useEffect(() => {
    answered.current = null;
    expired.current = null;
  }, [challenge.id]);

  // Timeout detection (visual clock); the server independently enforces expiry.
  useEffect(() => {
    if (locked || answered.current === challenge.id || expired.current === challenge.id) return;
    if (t > challenge.inputEndsAt + expireGraceMs) {
      expired.current = challenge.id;
      playSound("timeup");
      onExpire();
    }
  }, [t, locked, challenge.id, challenge.inputEndsAt, expireGraceMs, onExpire]);

  const answer = useCallback(
    (selection: ChallengeSelection) => {
      if (locked || answered.current === challenge.id || expired.current === challenge.id) return;
      answered.current = challenge.id;
      onAnswer(selection);
    },
    [locked, challenge.id, onAnswer],
  );

  const pickTile = useCallback(
    (index: number) => {
      playSound("tap");
      answer({ index });
    },
    [answer],
  );
  const submitSequence = useCallback((sequence: ColorKey[]) => answer({ sequence }), [answer]);

  const payload = challenge.payload;
  const tileState = (index: number): ColorTileState => {
    if (!feedback) return "idle";
    if (feedback.pickedIndex === index) return feedback.kind === "correct" ? "correct" : "wrong";
    if (feedback.kind !== "correct" && feedback.validIndices?.includes(index)) return "lit";
    return feedback.validIndices ? "dim" : "idle";
  };

  return (
    <div className="flex w-full flex-col items-center gap-5 sm:gap-7">
      <ChallengeTimer opensAt={challenge.inputOpensAt} endsAt={challenge.inputEndsAt} now={t} frozen={locked} />
      {payload.kind === "memory" ? (
        <MemoryBoard
          key={challenge.id}
          payload={payload}
          challengeKey={challenge.id}
          playbackStartedAt={challenge.issuedAt}
          now={now}
          disabled={locked}
          onSubmit={submitSequence}
          revealSequence={feedback && feedback.kind !== "correct" ? feedback.sequence ?? payload.sequence : null}
        />
      ) : (
        <>
          <InstructionBanner payload={payload} challengeKey={challenge.id} />
          <TilesGrid tiles={payload.tiles} onPick={pickTile} disabled={locked} tileState={tileState} />
        </>
      )}
    </div>
  );
}
