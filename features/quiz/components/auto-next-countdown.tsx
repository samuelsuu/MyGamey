"use client";

import { Timer } from "lucide-react";
import { useTicker } from "@/hooks/use-server-clock";
import { cn } from "@/utils/cn";

/** "Next question in 4s" – counts down to the server's auto-advance time. */
export function AutoNextCountdown({
  at,
  now,
  label,
  className,
}: {
  at: string | null;
  now: () => number;
  label: string;
  className?: string;
}) {
  const t = useTicker(now, Boolean(at), 250);
  if (!at) return null;
  const seconds = Math.max(0, Math.ceil((Date.parse(at) - t) / 1000));
  return (
    <span
      role="timer"
      aria-label={`${label} in ${seconds} seconds`}
      className={cn("inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold text-white/80", className)}
    >
      <Timer className="h-4 w-4" aria-hidden />
      {seconds > 0 ? (
        <>
          {label} in <span className="font-display font-extrabold tabular text-white">{seconds}s</span>
        </>
      ) : (
        "Moving on…"
      )}
    </span>
  );
}
