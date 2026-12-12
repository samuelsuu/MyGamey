"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { useTicker } from "@/hooks/use-server-clock";
import { playSound } from "@/lib/sound";

/** Big 3‑2‑1 before play starts, synced to a start time in the `now()` clock domain. */
export function LeadInCountdown({ startsAt, now, label = "Get ready!" }: { startsAt: number; now: () => number; label?: string }) {
  const t = useTicker(now, true, 100);
  const remaining = Math.max(0, Math.ceil((startsAt - t) / 1000));
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (last.current === remaining) return;
    last.current = remaining;
    playSound(remaining > 0 ? "countdown" : "go");
  }, [remaining]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center" role="timer" aria-live="assertive">
      <p className="font-display text-2xl font-extrabold text-sun">{label}</p>
      <AnimatePresence mode="popLayout">
        <motion.span
          key={remaining}
          initial={{ scale: 2, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.4, opacity: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 22 }}
          className="font-display text-[9rem] font-black leading-none tabular"
        >
          {remaining > 0 ? remaining : "GO!"}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}
