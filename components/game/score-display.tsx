"use client";

import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useEffect } from "react";
import { cn } from "@/utils/cn";
import { formatScore } from "@/utils/format";

/** Animated score counter (counts up to new values) with an optional "+gain" pop. */
export function ScoreDisplay({
  score,
  gain,
  label = "Score",
  className,
  size = "md",
}: {
  score: number;
  gain?: number;
  label?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const reduced = useReducedMotion();
  const value = useMotionValue(score);
  const text = useTransform(value, (v) => formatScore(v));

  useEffect(() => {
    if (reduced) {
      value.set(score);
      return;
    }
    const controls = animate(value, score, { duration: 0.9, ease: "easeOut" });
    return () => controls.stop();
  }, [score, value, reduced]);

  const sizes = { sm: "text-xl", md: "text-3xl", lg: "text-5xl" };

  return (
    <div className={cn("relative inline-flex flex-col", className)} aria-label={`${label}: ${formatScore(score)}`}>
      <span className="text-[11px] font-bold uppercase tracking-widest opacity-70">{label}</span>
      <motion.span className={cn("font-display font-extrabold tabular leading-none", sizes[size])}>{text}</motion.span>
      <AnimatePresence>
        {gain && gain > 0 ? (
          <motion.span
            key={`${score}-${gain}`}
            initial={{ opacity: 0, y: 8, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            className="absolute -right-2 -top-3 translate-x-full rounded-full border-2 border-ink bg-leaf px-2 py-0.5 text-xs font-extrabold text-white"
          >
            +{formatScore(gain)}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
