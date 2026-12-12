"use client";

import { cn } from "@/utils/cn";

/** Per-challenge time bar, driven by the caller's clock (server-aligned in multiplayer). */
export function ChallengeTimer({ opensAt, endsAt, now, frozen }: { opensAt: number; endsAt: number; now: number; frozen?: boolean }) {
  const total = Math.max(1, endsAt - opensAt);
  const remaining = Math.max(0, Math.min(total, endsAt - Math.max(now, opensAt)));
  const fraction = remaining / total;
  const waiting = now < opensAt;
  return (
    <div className="w-full max-w-xl" aria-hidden>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className={cn(
            "h-full rounded-full",
            waiting ? "bg-white/30" : fraction < 0.25 ? "bg-berry" : fraction < 0.5 ? "bg-sun" : "bg-leaf",
          )}
          style={{ width: `${(waiting ? 1 : fraction) * 100}%`, transition: frozen ? "none" : "width 80ms linear" }}
        />
      </div>
    </div>
  );
}
