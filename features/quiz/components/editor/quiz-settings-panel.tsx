"use client";

import { Gauge } from "lucide-react";
import { useFormContext, useWatch } from "react-hook-form";
import { Badge } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { quizPoints } from "@/lib/scoring";
import type { QuizFormValues } from "@/lib/validation";
import type { Category } from "@/services/quiz-service";

export function QuizSettingsPanel({ categories, isPublished }: { categories: Category[]; isPublished?: boolean }) {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<QuizFormValues>();
  const ratio = useWatch({ control, name: "scoring.speed_bonus_ratio" }) ?? 0.5;
  const streakBonus = useWatch({ control, name: "scoring.streak_bonus" }) ?? 0;

  const fast = quizPoints({ base: 1000, elapsedMs: 0, limitMs: 20000, speedBonusRatio: Number(ratio), streak: 0, streakBonus: 0 });
  const slow = quizPoints({ base: 1000, elapsedMs: 20000, limitMs: 20000, speedBonusRatio: Number(ratio), streak: 0, streakBonus: 0 });

  return (
    <div className="space-y-5 rounded-[var(--radius-card)] border-2 border-ink bg-paper p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-extrabold">Quiz details</h2>
        {isPublished !== undefined ? <Badge tone={isPublished ? "leaf" : "neutral"}>{isPublished ? "Published" : "Draft"}</Badge> : null}
      </div>
      <Field label="Title" htmlFor="quiz-title" error={errors.title?.message}>
        <Input id="quiz-title" placeholder="e.g. Harvest Bible Blitz" aria-invalid={Boolean(errors.title)} {...register("title")} />
      </Field>
      <Field label="Description" htmlFor="quiz-description" error={errors.description?.message} hint="Optional – shown to hosts in the library.">
        <Textarea id="quiz-description" rows={3} {...register("description")} />
      </Field>
      <Field label="Category" htmlFor="quiz-category">
        <Select id="quiz-category" {...register("category_id")}>
          <option value="">Uncategorised</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>

      <fieldset className="space-y-4 rounded-2xl bg-ink/[0.03] p-4">
        <legend className="flex items-center gap-2 px-1 text-sm font-bold">
          <Gauge className="h-4 w-4" aria-hidden /> Scoring
        </legend>
        <Field label={`Speed bonus: ${Math.round(Number(ratio) * 100)}%`} htmlFor="speed-ratio" hint={`Correct answers earn ${fast} pts instantly, ${slow} pts at the buzzer (on a 1,000-pt question).`}>
          <input
            id="speed-ratio"
            type="range"
            min={0}
            max={1}
            step={0.05}
            className="w-full accent-[var(--color-harvest)]"
            {...register("scoring.speed_bonus_ratio", { valueAsNumber: true })}
          />
        </Field>
        <Field label="Streak bonus per answer" htmlFor="streak-bonus" hint={streakBonus ? `Up to +${Number(streakBonus) * 5} pts for a 5+ streak.` : "Off – no extra points for streaks."}>
          <Select id="streak-bonus" {...register("scoring.streak_bonus", { valueAsNumber: true })}>
            {[0, 25, 50, 100].map((v) => (
              <option key={v} value={v}>
                {v === 0 ? "None" : `+${v} per streak step`}
              </option>
            ))}
          </Select>
        </Field>
      </fieldset>
    </div>
  );
}
