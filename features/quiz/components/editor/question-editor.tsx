"use client";

import { ArrowDown, ArrowUp, Copy, Plus, Trash2, X } from "lucide-react";
import { Controller, useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import type { QuizFormValues } from "@/lib/validation";
import { cn } from "@/utils/cn";
import { AnswerShape, ANSWER_STYLES } from "../../answer-styles";
import { ImageUpload } from "./image-upload";

const TIME_LIMITS = [5, 10, 15, 20, 30, 45, 60, 90, 120];
const POINTS = [0, 500, 1000, 2000];

export function QuestionEditor({
  index,
  total,
  onMove,
  onRemove,
  onDuplicate,
}: {
  index: number;
  total: number;
  onMove: (to: number) => void;
  onRemove: () => void;
  onDuplicate: () => void;
}) {
  const {
    register,
    control,
    setValue,
    formState: { errors },
  } = useFormContext<QuizFormValues>();
  const options = useFieldArray({ control, name: `questions.${index}.options` });
  const type = useWatch({ control, name: `questions.${index}.question_type` });
  const optionValues = useWatch({ control, name: `questions.${index}.options` }) ?? [];
  const qErrors = errors.questions?.[index];
  const isTrueFalse = type === "true_false";

  function markCorrect(optionIndex: number) {
    optionValues.forEach((_, i) => setValue(`questions.${index}.options.${i}.is_correct`, i === optionIndex, { shouldDirty: true, shouldValidate: true }));
  }

  function changeType(next: "multiple_choice" | "true_false") {
    setValue(`questions.${index}.question_type`, next, { shouldDirty: true });
    if (next === "true_false") {
      options.replace([
        { label: "True", is_correct: true },
        { label: "False", is_correct: false },
      ]);
    } else if (optionValues.length < 4) {
      options.replace([
        ...optionValues.map((o) => ({ ...o, label: o.label === "True" || o.label === "False" ? "" : o.label })),
        ...Array.from({ length: 4 - optionValues.length }, () => ({ label: "", is_correct: false })),
      ]);
    }
  }

  return (
    <li className="rounded-[var(--radius-card)] border-2 border-ink bg-paper p-4 sm:p-5" aria-label={`Question ${index + 1}`}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink font-display font-extrabold text-white">{index + 1}</span>
        <Select
          aria-label="Question type"
          value={type}
          onChange={(e) => changeType(e.target.value as "multiple_choice" | "true_false")}
          className="h-9 w-auto rounded-xl py-0 text-sm"
        >
          <option value="multiple_choice">Multiple choice</option>
          <option value="true_false">True / false</option>
        </Select>
        <div className="ml-auto flex gap-1">
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => onMove(index - 1)} disabled={index === 0} aria-label="Move question up">
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => onMove(index + 1)} disabled={index === total - 1} aria-label="Move question down">
            <ArrowDown className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={onDuplicate} aria-label="Duplicate question">
            <Copy className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-9 w-9 text-berry" onClick={onRemove} aria-label="Delete question">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_180px]">
        <Field label="Question" htmlFor={`q-${index}-prompt`} error={qErrors?.prompt?.message}>
          <Textarea
            id={`q-${index}-prompt`}
            rows={2}
            maxLength={300}
            placeholder="Type your question…"
            aria-invalid={Boolean(qErrors?.prompt)}
            {...register(`questions.${index}.prompt`)}
          />
        </Field>
        <Controller
          control={control}
          name={`questions.${index}.image_url`}
          render={({ field }) => <ImageUpload value={field.value ?? ""} onChange={field.onChange} label={`Image for question ${index + 1}`} />}
        />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-sm">
        <Field label="Time limit" htmlFor={`q-${index}-time`}>
          <Select id={`q-${index}-time`} {...register(`questions.${index}.time_limit_seconds`, { valueAsNumber: true })}>
            {TIME_LIMITS.map((t) => (
              <option key={t} value={t}>
                {t} seconds
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Points" htmlFor={`q-${index}-points`}>
          <Select id={`q-${index}-points`} {...register(`questions.${index}.points`, { valueAsNumber: true })}>
            {POINTS.map((p) => (
              <option key={p} value={p}>
                {p === 0 ? "No points" : p === 2000 ? "Double (2000)" : `${p}`}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <fieldset className="mt-5">
        <legend className="mb-2 text-sm font-semibold">Answers – select the correct one</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {options.fields.map((opt, i) => {
            const style = ANSWER_STYLES[i];
            const correct = optionValues[i]?.is_correct ?? false;
            return (
              <div key={opt.id} className={cn("flex items-center gap-2 rounded-2xl border-2 p-1.5 pr-2", correct ? "border-ink bg-leaf/10" : "border-ink/15 bg-white")}>
                <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-ink", style.bg, style.text)}>
                  <AnswerShape index={i} className="h-5 w-5" />
                </span>
                <input
                  aria-label={`Answer ${i + 1}`}
                  readOnly={isTrueFalse}
                  maxLength={120}
                  placeholder={`Answer ${i + 1}`}
                  className="h-10 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-[15px] focus:outline-none read-only:font-semibold"
                  aria-invalid={Boolean(qErrors?.options?.[i]?.label)}
                  {...register(`questions.${index}.options.${i}.label`)}
                />
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold">
                  <input
                    type="radio"
                    name={`q-${index}-correct`}
                    checked={correct}
                    onChange={() => markCorrect(i)}
                    className="h-5 w-5 accent-[var(--color-leaf)]"
                  />
                  <span className="sr-only sm:not-sr-only">Correct</span>
                </label>
                {!isTrueFalse && options.fields.length > 2 ? (
                  <button
                    type="button"
                    onClick={() => {
                      const wasCorrect = correct;
                      options.remove(i);
                      if (wasCorrect) setTimeout(() => setValue(`questions.${index}.options.0.is_correct`, true, { shouldDirty: true }), 0);
                    }}
                    className="rounded-lg p-1 text-muted hover:bg-berry/10 hover:text-berry"
                    aria-label={`Remove answer ${i + 1}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
        {!isTrueFalse && options.fields.length < 4 ? (
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => options.append({ label: "", is_correct: false })}>
            <Plus className="h-4 w-4" aria-hidden /> Add answer
          </Button>
        ) : null}
        {qErrors?.options?.message || qErrors?.options?.root?.message ? (
          <p role="alert" className="mt-2 text-sm font-medium text-berry">
            {qErrors.options.message ?? qErrors.options.root?.message}
          </p>
        ) : qErrors?.options && Array.isArray(qErrors.options) && qErrors.options.some((o) => o?.label) ? (
          <p role="alert" className="mt-2 text-sm font-medium text-berry">
            Every answer needs text.
          </p>
        ) : null}
      </fieldset>
    </li>
  );
}
