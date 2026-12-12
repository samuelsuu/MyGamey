"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Eye, EyeOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import type { QuizDetail } from "@/services/quiz-service";
import { AnswerOption } from "./answer-option";
import { QuestionCard } from "./question-card";

/** Step through a quiz exactly as players will see it, with an optional answer reveal. */
export function QuizPreview({ questions }: { questions: QuizDetail["questions"] }) {
  const [index, setIndex] = useState(0);
  const [reveal, setReveal] = useState(false);
  const q = questions[index];

  const step = useCallback(
    (delta: number) => {
      setIndex((i) => Math.min(questions.length - 1, Math.max(0, i + delta)));
      setReveal(false);
    },
    [questions.length],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
      if (e.key.toLowerCase() === "r") setReveal((r) => !r);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  if (!q) return <EmptyState title="This quiz has no questions yet" />;

  return (
    <div className="stage rounded-[2rem] border-2 border-ink p-4 sm:p-8">
      <AnimatePresence mode="wait">
        <motion.div key={q.id} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="space-y-5">
          <QuestionCard
            number={index + 1}
            total={questions.length}
            prompt={q.prompt}
            imageUrl={q.image_url}
            points={q.points}
            timer={
              <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full border-4 border-leaf font-display text-xl font-extrabold">
                {q.time_limit_seconds}
              </span>
            }
          />
          <div className={`grid gap-3 ${q.options.length > 2 ? "sm:grid-cols-2" : ""}`}>
            {q.options.map((o) => (
              <AnswerOption key={o.position} index={o.position} label={o.label} state={reveal ? (o.is_correct ? "correct" : "dimmed") : "idle"} />
            ))}
          </div>
        </motion.div>
      </AnimatePresence>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost-dark" onClick={() => step(-1)} disabled={index === 0}>
          <ChevronLeft className="h-5 w-5" aria-hidden /> Previous
        </Button>
        <Button variant="sun" onClick={() => setReveal((r) => !r)} aria-pressed={reveal}>
          {reveal ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />} {reveal ? "Hide answer" : "Reveal answer"}
        </Button>
        <Button variant="ghost-dark" onClick={() => step(1)} disabled={index === questions.length - 1}>
          Next <ChevronRight className="h-5 w-5" aria-hidden />
        </Button>
      </div>
      <p className="mt-3 text-center text-xs text-white/50">Keyboard: ← → to navigate, R to reveal</p>
    </div>
  );
}
