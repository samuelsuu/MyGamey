"use client";

import confetti from "canvas-confetti";

const COLORS = ["#FF7A1A", "#FFC928", "#1FAE5B", "#E8436F", "#2F6FED", "#7B4DE0"];

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A short burst from both sides – used for the winner celebration. */
export function celebrate(durationMs = 2600): () => void {
  if (reducedMotion()) return () => undefined;
  const end = Date.now() + durationMs;
  let frame = 0;
  const tick = () => {
    confetti({ particleCount: 4, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, colors: COLORS, disableForReducedMotion: true });
    confetti({ particleCount: 4, angle: 120, spread: 70, origin: { x: 1, y: 0.7 }, colors: COLORS, disableForReducedMotion: true });
    if (Date.now() < end) frame = requestAnimationFrame(tick);
  };
  tick();
  return () => cancelAnimationFrame(frame);
}

export function pop(x = 0.5, y = 0.5): void {
  if (reducedMotion()) return;
  confetti({ particleCount: 60, spread: 80, startVelocity: 35, origin: { x, y }, colors: COLORS, disableForReducedMotion: true });
}
