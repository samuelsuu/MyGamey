"use client";

import { motion } from "framer-motion";
import { Flame, RotateCcw, Target, Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import { formatScore } from "@/utils/format";

export interface GameOverStats {
  score: number;
  correct: number;
  answered: number;
  bestStreak: number;
  level: number;
}

/** End-of-run summary card (practice game over, or "out of lives" in multiplayer). */
export function GameOverCard({
  title,
  subtitle,
  stats,
  best,
  isNewBest,
  onPlayAgain,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  stats: GameOverStats;
  best?: number | null;
  isNewBest?: boolean;
  onPlayAgain?: () => void;
  children?: ReactNode;
}) {
  const accuracy = stats.answered > 0 ? Math.round((stats.correct / stats.answered) * 100) : 0;
  const items = [
    { label: "Correct", value: `${stats.correct}/${stats.answered}`, icon: Target },
    { label: "Accuracy", value: `${accuracy}%`, icon: Target },
    { label: "Best streak", value: String(stats.bestStreak), icon: Flame },
    { label: "Level", value: String(stats.level), icon: Trophy },
  ];
  return (
    <motion.section
      initial={{ opacity: 0, y: 24, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 26 }}
      className="w-full max-w-md rounded-[2rem] border-2 border-white/15 bg-white/[0.07] p-6 text-center sm:p-8"
      aria-labelledby="game-over-title"
    >
      <h2 id="game-over-title" className="font-display text-3xl font-extrabold">
        {title}
      </h2>
      {subtitle ? <div className="mt-1 text-white/70">{subtitle}</div> : null}
      <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-white/60">Final score</p>
      <p className="font-display text-6xl font-black tabular text-sun">{formatScore(stats.score)}</p>
      {isNewBest ? (
        <p className="mt-2 inline-flex rounded-full border-2 border-ink bg-sun px-3 py-1 text-sm font-extrabold text-ink">New personal best!</p>
      ) : best != null ? (
        <p className="mt-2 text-sm text-white/60">Best: {formatScore(best)}</p>
      ) : null}
      <dl className="mt-6 grid grid-cols-2 gap-2.5">
        {items.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-2xl bg-white/10 px-3 py-2.5">
            <dt className="flex items-center justify-center gap-1 text-[11px] font-bold uppercase tracking-wider text-white/60">
              <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
            </dt>
            <dd className="font-display text-xl font-extrabold tabular">{value}</dd>
          </div>
        ))}
      </dl>
      {children}
      {onPlayAgain ? (
        <button
          type="button"
          onClick={onPlayAgain}
          autoFocus
          className={cn(
            "mt-6 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-harvest text-lg font-bold text-ink",
            "shadow-[0_4px_0_0_rgb(0_0_0/0.5)] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none",
          )}
        >
          <RotateCcw className="h-5 w-5" aria-hidden /> Play again
        </button>
      ) : null}
    </motion.section>
  );
}
