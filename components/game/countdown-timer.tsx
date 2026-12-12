"use client";

import { useEffect, useRef } from "react";
import { playSound } from "@/lib/sound";
import { cn } from "@/utils/cn";

/**
 * Circular countdown rendered from SERVER timestamps (startedAt/endsAt) and a server-aligned
 * `now`. It is purely visual: the database decides when time is actually up.
 */
export function CountdownTimer({
  startedAt,
  endsAt,
  now,
  pausedAt,
  size = 88,
  tickSound = false,
  className,
  tone = "dark",
}: {
  startedAt: string;
  endsAt: string;
  now: number;
  pausedAt?: string | null;
  size?: number;
  tickSound?: boolean;
  className?: string;
  tone?: "dark" | "light";
}) {
  const start = Date.parse(startedAt);
  const end = Date.parse(endsAt);
  const reference = pausedAt ? Date.parse(pausedAt) : now;
  const total = Math.max(1, end - start);
  const remainingMs = Math.max(0, Math.min(total, end - reference));
  const seconds = Math.ceil(remainingMs / 1000);
  const fraction = remainingMs / total;
  const urgent = seconds <= 5 && remainingMs > 0;

  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (!tickSound || pausedAt) return;
    if (urgent && lastTick.current !== seconds) {
      lastTick.current = seconds;
      playSound("tick");
    }
    if (remainingMs === 0 && lastTick.current !== 0) {
      lastTick.current = 0;
      playSound("timeup");
    }
  }, [seconds, urgent, remainingMs, tickSound, pausedAt]);

  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  const stroke = urgent ? "var(--color-berry)" : fraction > 0.5 ? "var(--color-leaf)" : "var(--color-sun)";

  return (
    <div
      className={cn("relative grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
      role="timer"
      aria-live="off"
      aria-label={pausedAt ? `Paused with ${seconds} seconds left` : `${seconds} seconds left`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={8} stroke={tone === "dark" ? "rgb(255 255 255 / 0.12)" : "rgb(23 18 43 / 0.1)"} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={8}
          strokeLinecap="round"
          stroke={stroke}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - fraction)}
          style={{ transition: "stroke-dashoffset 0.12s linear, stroke 0.3s" }}
        />
      </svg>
      <span
        className={cn(
          "absolute font-display font-extrabold tabular",
          urgent && "animate-pulse text-berry",
          !urgent && (tone === "dark" ? "text-white" : "text-ink"),
        )}
        style={{ fontSize: size * 0.36 }}
      >
        {pausedAt ? "II" : seconds}
      </span>
    </div>
  );
}

/** Thin progress bar version for compact layouts. */
export function CountdownBar({ startedAt, endsAt, now, pausedAt }: { startedAt: string; endsAt: string; now: number; pausedAt?: string | null }) {
  const start = Date.parse(startedAt);
  const end = Date.parse(endsAt);
  const reference = pausedAt ? Date.parse(pausedAt) : now;
  const fraction = Math.max(0, Math.min(1, (end - reference) / Math.max(1, end - start)));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10" aria-hidden>
      <div
        className={cn("h-full rounded-full", fraction < 0.25 ? "bg-berry" : fraction < 0.5 ? "bg-sun" : "bg-leaf")}
        style={{ width: `${fraction * 100}%`, transition: "width 0.12s linear" }}
      />
    </div>
  );
}
