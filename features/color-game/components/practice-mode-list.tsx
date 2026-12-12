"use client";

import { motion } from "framer-motion";
import { ArrowRight, Trophy } from "lucide-react";
import Link from "next/link";
import type { ColorMode } from "@/lib/scoring";
import { cn } from "@/utils/cn";
import { formatScore } from "@/utils/format";
import { useBestScore } from "../best-scores";
import { MODE_INFO } from "../engine";
import { ModeArt } from "./mode-art";

const MODES: { mode: ColorMode; bg: string }[] = [
  { mode: "reaction", bg: "bg-sky text-white" },
  { mode: "memory", bg: "bg-sun text-ink" },
  { mode: "reverse", bg: "bg-berry text-white" },
];

/** Mode picker cards with each mode's personal best on this device. */
export function PracticeModeList() {
  const bests: Record<ColorMode, number | null> = {
    reaction: useBestScore("reaction"),
    memory: useBestScore("memory"),
    reverse: useBestScore("reverse"),
  };

  return (
    <ul className="grid gap-5 md:grid-cols-3">
      {MODES.map(({ mode, bg }, i) => {
        const info = MODE_INFO[mode];
        const best = bests[mode];
        return (
          <motion.li
            key={mode}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            whileHover={{ y: -5 }}
          >
            <Link
              href={`/practice/${mode}`}
              className={cn("group flex h-full flex-col gap-4 rounded-[2rem] border-2 border-ink p-6 shadow-pop", bg)}
            >
              <ModeArt mode={mode} className="w-24" />
              <div>
                <h2 className="font-display text-2xl font-extrabold">{info.title}</h2>
                <p className="mt-1 font-semibold opacity-90">{info.tagline}</p>
                <p className="mt-2 text-sm opacity-80">{info.howTo}</p>
              </div>
              <div className="mt-auto flex items-center justify-between pt-2">
                <span className="inline-flex items-center gap-1 text-sm font-bold opacity-90">
                  <Trophy className="h-4 w-4" aria-hidden />
                  {best != null ? `Best ${formatScore(best)}` : "No score yet"}
                </span>
                <span className="inline-flex h-10 items-center gap-1.5 rounded-xl border-2 border-ink bg-ink px-4 text-sm font-semibold text-white">
                  Play <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
                </span>
              </div>
            </Link>
          </motion.li>
        );
      })}
    </ul>
  );
}
