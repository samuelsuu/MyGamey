"use client";

import { motion } from "framer-motion";
import { Crown, Trophy, Users } from "lucide-react";
import { useEffect } from "react";
import { podium } from "@/lib/leaderboard";
import { playSound } from "@/lib/sound";
import { cn } from "@/utils/cn";
import { formatScore } from "@/utils/format";
import { celebrate } from "./confetti";
import type { LeaderboardRow } from "./leaderboard";
import { ParticipantAvatar } from "./participant-avatar";

const STEPS = [
  { place: 2, height: "h-28 sm:h-36", color: "bg-[#dfe3ee]", delay: 0.6 },
  { place: 1, height: "h-40 sm:h-52", color: "bg-sun", delay: 1.3 },
  { place: 3, height: "h-20 sm:h-28", color: "bg-[#f0b27a]", delay: 0.2 },
] as const;

/** Final celebration: podium (handles ties), totals and confetti. */
export function WinnerPodium({
  rows,
  totalParticipants,
  highlightId,
  celebrateOnMount = true,
}: {
  rows: LeaderboardRow[];
  totalParticipants: number;
  highlightId?: string | null;
  celebrateOnMount?: boolean;
}) {
  const { first, second, third } = podium(rows);
  const byPlace = { 1: first, 2: second, 3: third } as const;
  const highest = rows[0]?.score ?? 0;

  useEffect(() => {
    if (!celebrateOnMount || rows.length === 0) return;
    const t = window.setTimeout(() => {
      playSound("winner");
      celebrate();
    }, 1300);
    return () => window.clearTimeout(t);
  }, [celebrateOnMount, rows.length]);

  return (
    <div className="w-full">
      <div className="mx-auto flex max-w-3xl items-end justify-center gap-2 sm:gap-4">
        {STEPS.map((step) => {
          const winners = byPlace[step.place];
          return (
            <div key={step.place} className="flex flex-1 flex-col items-center">
              <motion.div
                initial={{ opacity: 0, y: 30, scale: 0.8 }}
                animate={{ opacity: winners.length ? 1 : 0.3, y: 0, scale: 1 }}
                transition={{ delay: step.delay + 0.4, type: "spring", stiffness: 260, damping: 18 }}
                className="mb-3 flex min-h-24 flex-col items-center gap-1 text-center"
              >
                {step.place === 1 && winners.length ? <Crown className="h-8 w-8 text-sun" aria-hidden /> : null}
                <div className="flex -space-x-3">
                  {winners.slice(0, 3).map((w) => (
                    <ParticipantAvatar key={w.id} name={w.name} seed={w.avatarSeed ?? 0} size={step.place === 1 ? "lg" : "md"} />
                  ))}
                </div>
                <p className={cn("max-w-[10rem] truncate font-display font-extrabold", step.place === 1 ? "text-xl sm:text-2xl" : "text-base sm:text-lg")}>
                  {winners.length ? winners.map((w) => w.name).join(" & ") : "—"}
                  {winners.some((w) => w.id === highlightId) ? " (you!)" : ""}
                </p>
                {winners.length ? <p className="text-sm font-bold tabular opacity-80">{formatScore(winners[0].score)} pts</p> : null}
              </motion.div>
              <motion.div
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ delay: step.delay, duration: 0.6, ease: "backOut" }}
                style={{ originY: 1 }}
                className={cn("grid w-full place-items-start justify-center rounded-t-2xl border-2 border-b-0 border-ink pt-3 text-ink", step.height, step.color)}
              >
                <span className="font-display text-4xl font-black sm:text-5xl">{step.place}</span>
              </motion.div>
            </div>
          );
        })}
      </div>
      <motion.dl
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2 }}
        className="mx-auto mt-6 grid max-w-md grid-cols-2 gap-3 text-center"
      >
        <div className="rounded-2xl bg-white/10 px-4 py-3">
          <dt className="flex items-center justify-center gap-1 text-xs font-bold uppercase tracking-wider opacity-70">
            <Users className="h-3.5 w-3.5" aria-hidden /> Players
          </dt>
          <dd className="font-display text-2xl font-extrabold tabular">{totalParticipants}</dd>
        </div>
        <div className="rounded-2xl bg-white/10 px-4 py-3">
          <dt className="flex items-center justify-center gap-1 text-xs font-bold uppercase tracking-wider opacity-70">
            <Trophy className="h-3.5 w-3.5" aria-hidden /> Top score
          </dt>
          <dd className="font-display text-2xl font-extrabold tabular">{formatScore(highest)}</dd>
        </div>
      </motion.dl>
    </div>
  );
}
