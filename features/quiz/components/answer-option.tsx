"use client";

import { motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { cn } from "@/utils/cn";
import { AnswerShape, ANSWER_STYLES } from "../answer-styles";

export type AnswerOptionState = "idle" | "selected" | "dimmed" | "correct" | "incorrect";

/** Big, colour + shape coded answer button. Used on phones, the host screen and previews. */
export function AnswerOption({
  index,
  label,
  state = "idle",
  onSelect,
  disabled,
  count,
  size = "md",
}: {
  index: number;
  label: string;
  state?: AnswerOptionState;
  onSelect?: (index: number) => void;
  disabled?: boolean;
  count?: number;
  size?: "md" | "lg";
}) {
  const style = ANSWER_STYLES[index % 4];
  const interactive = Boolean(onSelect) && !disabled;
  const Tag = onSelect ? motion.button : motion.div;

  return (
    <Tag
      {...(onSelect ? { type: "button" as const, onClick: () => onSelect(index), disabled, "aria-pressed": state === "selected" } : {})}
      whileTap={interactive ? { scale: 0.96 } : undefined}
      animate={{
        opacity: state === "dimmed" || state === "incorrect" ? 0.35 : 1,
        scale: state === "correct" ? 1.02 : 1,
      }}
      className={cn(
        "relative flex w-full items-center gap-3 rounded-2xl border-2 border-ink text-left font-bold shadow-pop-sm transition-shadow",
        style.bg,
        style.text,
        size === "lg" ? "min-h-24 px-5 py-4 text-xl sm:text-2xl" : "min-h-20 px-4 py-3 text-lg",
        interactive && "cursor-pointer hover:shadow-pop",
        state === "selected" && "ring-4 ring-white ring-offset-2 ring-offset-ink",
        state === "correct" && "ring-4 ring-white",
      )}
      aria-label={`${style.name}: ${label}${state === "correct" ? " (correct answer)" : ""}`}
    >
      <AnswerShape index={index} className={size === "lg" ? "h-8 w-8 shrink-0" : "h-6 w-6 shrink-0"} />
      <span className="flex-1 break-words leading-tight">{label}</span>
      {typeof count === "number" ? <span className="rounded-xl bg-black/20 px-2.5 py-1 text-base tabular">{count}</span> : null}
      {state === "correct" ? <Check className="h-7 w-7 shrink-0" strokeWidth={3} aria-hidden /> : null}
      {state === "incorrect" ? <X className="h-7 w-7 shrink-0" strokeWidth={3} aria-hidden /> : null}
    </Tag>
  );
}
