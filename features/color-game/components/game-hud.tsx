"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Flame, Heart, Layers } from "lucide-react";
import { ScoreDisplay } from "@/components/game/score-display";
import { cn } from "@/utils/cn";
import type { HudStats } from "../types";

export function LivesHearts({ lives, maxLives, size = "md" }: { lives: number; maxLives: number; size?: "sm" | "md" }) {
  const shown = Math.min(Math.max(maxLives, lives), 10);
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${lives} of ${maxLives} lives left`}>
      {Array.from({ length: shown }, (_, i) => (
        <Heart
          key={i}
          aria-hidden
          className={cn(size === "sm" ? "h-3.5 w-3.5" : "h-5 w-5", i < lives ? "fill-berry text-berry" : "text-white/25")}
        />
      ))}
    </span>
  );
}

/** Score, lives, combo streak and level – shared by practice and multiplayer. */
export function GameHud({ stats, className }: { stats: HudStats; className?: string }) {
  const multiplier = 1 + Math.min(stats.streak, 10) * 0.1;
  return (
    <div className={cn("flex w-full items-end justify-between gap-3", className)}>
      <ScoreDisplay score={stats.score} gain={stats.lastGain} size="md" />
      <div className="flex flex-col items-end gap-1.5">
        <LivesHearts lives={stats.lives} maxLives={stats.maxLives} />
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-1" aria-label={`Level ${stats.level}`}>
            <Layers className="h-3.5 w-3.5" aria-hidden /> Lv {stats.level}
          </span>
          <AnimatePresence>
            {stats.streak >= 2 ? (
              <motion.span
                key="streak"
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                className="inline-flex items-center gap-1 rounded-full bg-harvest px-2 py-1 text-ink"
                aria-label={`Combo streak ${stats.streak}, multiplier ${multiplier.toFixed(1)}`}
              >
                <Flame className="h-3.5 w-3.5" aria-hidden /> {stats.streak} · ×{multiplier.toFixed(1)}
              </motion.span>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
