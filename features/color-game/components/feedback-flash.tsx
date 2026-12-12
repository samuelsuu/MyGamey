"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Clock, X } from "lucide-react";
import { cn } from "@/utils/cn";
import { formatScore } from "@/utils/format";
import type { ChallengeFeedback } from "../types";

const COPY = {
  correct: { label: "Nice!", icon: Check, cls: "bg-leaf text-white" },
  wrong: { label: "Oops!", icon: X, cls: "bg-berry text-white" },
  expired: { label: "Too slow!", icon: Clock, cls: "bg-sun text-ink" },
} as const;

/** Short pill announcing the result of the last challenge (also announced to screen readers). */
export function FeedbackFlash({ feedback, feedbackKey }: { feedback: ChallengeFeedback | null; feedbackKey: string }) {
  return (
    <div className="flex h-12 items-center justify-center" aria-live="assertive">
      <AnimatePresence mode="wait">
        {feedback ? (
          <motion.div
            key={feedbackKey}
            initial={{ scale: 0.6, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: "spring", stiffness: 600, damping: 26 }}
            className={cn("inline-flex items-center gap-2 rounded-full border-2 border-ink px-4 py-2 font-display text-lg font-extrabold", COPY[feedback.kind].cls)}
          >
            {(() => {
              const Icon = COPY[feedback.kind].icon;
              return <Icon className="h-5 w-5" aria-hidden strokeWidth={3} />;
            })()}
            {COPY[feedback.kind].label}
            {feedback.kind === "correct" ? <span className="tabular">+{formatScore(feedback.points)}</span> : <span className="text-sm opacity-80">−1 life</span>}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
