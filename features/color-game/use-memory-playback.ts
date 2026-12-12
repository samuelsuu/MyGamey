"use client";

import { useEffect, useRef, useState } from "react";
import { playSound, type SoundName } from "@/lib/sound";
import type { ColorKey } from "./engine";

/** Delay before the first flash – must match the engine's displayMs formula (600 + n × step). */
export const MEMORY_INTRO_MS = 600;

export interface PlaybackFrame {
  /** Index in the sequence currently flashing, or null between flashes. */
  stepIndex: number | null;
  litColor: ColorKey | null;
  done: boolean;
}

export function playbackFrame(sequence: readonly ColorKey[], stepMs: number, elapsedMs: number): PlaybackFrame {
  const total = MEMORY_INTRO_MS + sequence.length * stepMs;
  if (elapsedMs >= total) return { stepIndex: null, litColor: null, done: true };
  if (elapsedMs < MEMORY_INTRO_MS) return { stepIndex: null, litColor: null, done: false };
  const into = elapsedMs - MEMORY_INTRO_MS;
  const index = Math.floor(into / stepMs);
  const lit = into - index * stepMs < stepMs * 0.7;
  return { stepIndex: lit ? index : null, litColor: lit ? sequence[index] : null, done: false };
}

const PAD_SOUNDS: Partial<Record<ColorKey, SoundName>> = {
  red: "pad-red",
  blue: "pad-blue",
  green: "pad-green",
  yellow: "pad-yellow",
  purple: "pad-purple",
  orange: "pad-orange",
};

export function playPad(color: ColorKey): void {
  playSound(PAD_SOUNDS[color] ?? "tap");
}

/**
 * Drives the memory sequence playback from a start time in the `now()` clock domain, so a
 * player who reconnects mid-playback sees the correct frame. Plays a pad tone per flash.
 */
export function useMemoryPlayback(
  sequence: readonly ColorKey[],
  stepMs: number,
  startedAt: number,
  now: () => number,
  key: string,
): PlaybackFrame {
  const [frame, setFrame] = useState<PlaybackFrame>(() => playbackFrame(sequence, stepMs, now() - startedAt));
  const lastSounded = useRef<number | null>(null);

  useEffect(() => {
    lastSounded.current = null;
    let raf = 0;
    const loop = () => {
      const next = playbackFrame(sequence, stepMs, now() - startedAt);
      setFrame((prev) => (prev.stepIndex === next.stepIndex && prev.done === next.done ? prev : next));
      if (next.stepIndex !== null && next.litColor && lastSounded.current !== next.stepIndex) {
        lastSounded.current = next.stepIndex;
        playPad(next.litColor);
      }
      if (!next.done) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // `key` restarts playback for a new challenge even if the sequence is identical.
  }, [sequence, stepMs, startedAt, now, key]);

  return frame;
}
