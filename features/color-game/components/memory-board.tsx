"use client";

import { Eye, Hand } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ColorTile, type ColorTileState } from "@/components/game/color-tile";
import { cn } from "@/utils/cn";
import { checkMemoryProgress, COLORS, type ColorKey, type MemoryPayload } from "../engine";
import { playPad, useMemoryPlayback } from "../use-memory-playback";

/**
 * Render with `key={challengeKey}` so input state resets for each new challenge.
 * Simon-style memory board: plays the sequence (visual + audio), then collects the player's
 * taps, validating each tap incrementally. Calls onSubmit once – on completion or first slip.
 */
export function MemoryBoard({
  payload,
  challengeKey,
  playbackStartedAt,
  now,
  disabled,
  onSubmit,
  revealSequence,
}: {
  payload: MemoryPayload;
  challengeKey: string;
  playbackStartedAt: number;
  now: () => number;
  disabled: boolean;
  onSubmit: (sequence: ColorKey[]) => void;
  /** When set (after a result), the correct sequence is shown under the board. */
  revealSequence?: ColorKey[] | null;
}) {
  const frame = useMemoryPlayback(payload.sequence, payload.step_ms, playbackStartedAt, now, challengeKey);
  const [input, setInput] = useState<ColorKey[]>([]);
  const [slip, setSlip] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const inputOpen = frame.done && !disabled && !submitted;

  const press = useCallback(
    (color: ColorKey, padIndex: number) => {
      if (!inputOpen) return;
      playPad(color);
      const next = [...input, color];
      const progress = checkMemoryProgress(payload.sequence, next);
      setInput(next);
      if (progress === "wrong") {
        setSlip(padIndex);
        setSubmitted(true);
        onSubmit(next);
      } else if (progress === "complete") {
        setSubmitted(true);
        onSubmit(next);
      }
    },
    [inputOpen, input, payload.sequence, onSubmit],
  );

  useEffect(() => {
    if (!inputOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const n = Number.parseInt(e.key, 10);
      if (Number.isInteger(n) && n >= 1 && n <= payload.pads.length) {
        e.preventDefault();
        press(payload.pads[n - 1], n - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inputOpen, payload.pads, press]);

  const padState = (color: ColorKey, i: number): ColorTileState => {
    if (frame.litColor === color && !frame.done) return "lit";
    if (slip === i) return "wrong";
    if (!frame.done) return "dim";
    return "idle";
  };

  const watching = !frame.done;
  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-5">
      <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 font-display text-lg font-extrabold" aria-live="polite">
        {watching ? (
          <>
            <Eye className="h-5 w-5 text-sun" aria-hidden /> Watch closely…
          </>
        ) : submitted ? (
          "Checking…"
        ) : (
          <>
            <Hand className="h-5 w-5 text-leaf" aria-hidden /> Your turn – repeat it!
          </>
        )}
      </p>

      <div className={cn("grid w-full gap-3 sm:gap-4", payload.pads.length > 4 ? "grid-cols-3" : "grid-cols-2")} role="group" aria-label="Memory pads">
        {payload.pads.map((color, i) => (
          <ColorTile
            key={color}
            color={color}
            shortcut={i + 1}
            size="md"
            disabled={!inputOpen}
            state={padState(color, i)}
            onSelect={() => press(color, i)}
          />
        ))}
      </div>

      <MemoryProgress total={payload.sequence.length} entered={input.length} played={frame.done ? payload.sequence.length : frame.stepIndex ?? 0} watching={watching} />

      {revealSequence ? (
        <div className="flex flex-wrap items-center justify-center gap-1.5" aria-label="Correct sequence">
          {revealSequence.map((c, i) => (
            <span key={i} title={COLORS[c].label} className="h-5 w-5 rounded-md border-2 border-ink" style={{ backgroundColor: COLORS[c].hex }} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Dots showing how far through the sequence the player is. */
export function MemoryProgress({ total, entered, played, watching }: { total: number; entered: number; played: number; watching: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex flex-wrap justify-center gap-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={watching ? played : entered} aria-label={watching ? "Sequence playback" : "Your progress"}>
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-3 w-3 rounded-full border-2 border-white/40 transition-colors sm:h-3.5 sm:w-3.5",
              watching ? i < played && "border-sun bg-sun" : i < entered && "border-leaf bg-leaf",
            )}
          />
        ))}
      </div>
      <p className="text-xs font-semibold text-white/60 tabular">
        {watching ? `${total} colours to remember` : `${entered} / ${total}`}
      </p>
    </div>
  );
}
