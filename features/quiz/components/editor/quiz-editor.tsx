"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckSquare, ListChecks, Save, ToggleLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FormProvider, useFieldArray, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { toast } from "@/components/ui/toast";
import { DEFAULT_QUIZ_SCORING } from "@/lib/scoring";
import { quizSchema, type QuizFormValues, type QuizInput } from "@/lib/validation";
import type { Category } from "@/services/quiz-service";
import { saveQuizAction } from "../../actions";
import { QuestionEditor } from "./question-editor";
import { QuizSettingsPanel } from "./quiz-settings-panel";

export function newQuestion(type: "multiple_choice" | "true_false"): QuizFormValues["questions"][number] {
  return type === "true_false"
    ? {
        question_type: "true_false",
        prompt: "",
        image_url: "",
        time_limit_seconds: 15,
        points: 1000,
        options: [
          { label: "True", is_correct: true },
          { label: "False", is_correct: false },
        ],
      }
    : {
        question_type: "multiple_choice",
        prompt: "",
        image_url: "",
        time_limit_seconds: 20,
        points: 1000,
        options: [
          { label: "", is_correct: true },
          { label: "", is_correct: false },
          { label: "", is_correct: false },
          { label: "", is_correct: false },
        ],
      };
}

export const EMPTY_QUIZ: QuizFormValues = {
  title: "",
  description: "",
  category_id: "",
  cover_image_url: "",
  scoring: DEFAULT_QUIZ_SCORING,
  questions: [newQuestion("multiple_choice")],
};

/**
 * Quiz authoring: title/category/scoring, questions with 2–4 answers (or true/false),
 * images, timers, points and drag-free reordering (move up/down – keyboard friendly).
 * Saves atomically through the save_quiz database function.
 */
export function QuizEditor({
  initial,
  categories,
  isPublished,
}: {
  initial: QuizFormValues;
  categories: Category[];
  isPublished?: boolean;
}) {
  const router = useRouter();
  const methods = useForm<QuizFormValues, unknown, QuizInput>({
    resolver: zodResolver(quizSchema),
    defaultValues: initial,
    mode: "onBlur",
  });
  const { control, handleSubmit, formState } = methods;
  const questions = useFieldArray({ control, name: "questions" });
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!formState.isDirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [formState.isDirty]);

  async function onSubmit(values: QuizInput) {
    setSaving(true);
    setServerError(null);
    const result = await saveQuizAction(values);
    setSaving(false);
    if (!result.ok) {
      setServerError(result.error);
      toast.error(result.error);
      return;
    }
    toast.success("Quiz saved");
    methods.reset(values);
    if (!values.id) {
      router.replace(`/host/quizzes/${result.data.id}/edit`);
    } else {
      router.refresh();
    }
  }

  const questionErrors = formState.errors.questions;

  return (
    <FormProvider {...methods}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-8 lg:grid-cols-[320px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <QuizSettingsPanel categories={categories} isPublished={isPublished} />
        </aside>

        <section aria-labelledby="questions-heading" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="questions-heading" className="flex items-center gap-2 font-display text-2xl font-extrabold">
              <ListChecks className="h-6 w-6" aria-hidden /> Questions
              <span className="rounded-full bg-ink/5 px-2.5 py-0.5 text-sm">{questions.fields.length}</span>
            </h2>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => questions.append(newQuestion("multiple_choice"))} disabled={questions.fields.length >= 100}>
                <CheckSquare className="h-4 w-4" aria-hidden /> Multiple choice
              </Button>
              <Button variant="outline" size="sm" onClick={() => questions.append(newQuestion("true_false"))} disabled={questions.fields.length >= 100}>
                <ToggleLeft className="h-4 w-4" aria-hidden /> True / false
              </Button>
            </div>
          </div>

          {questions.fields.length === 0 ? (
            <EmptyState title="No questions yet" description="Add a multiple choice or true/false question to get started." />
          ) : (
            <ol className="space-y-4">
              {questions.fields.map((field, index) => (
                <QuestionEditor
                  key={field.id}
                  index={index}
                  total={questions.fields.length}
                  onMove={(to) => questions.move(index, to)}
                  onRemove={() => questions.remove(index)}
                  onDuplicate={() => questions.insert(index + 1, { ...methods.getValues(`questions.${index}`), id: undefined })}
                />
              ))}
            </ol>
          )}

          {typeof questionErrors?.message === "string" ? <Notice tone="error">{questionErrors.message}</Notice> : null}
          {serverError ? <Notice tone="error">{serverError}</Notice> : null}

          <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-2xl border-2 border-ink bg-paper/95 p-3 shadow-soft backdrop-blur">
            {formState.isDirty ? <span className="mr-auto text-sm font-semibold text-harvest-dark">Unsaved changes</span> : null}
            <Link href="/host/quizzes" className="px-3 text-sm font-semibold text-muted hover:text-ink">
              Cancel
            </Link>
            <Button type="submit" loading={saving}>
              <Save className="h-4 w-4" aria-hidden /> Save quiz
            </Button>
          </div>
        </section>
      </form>
    </FormProvider>
  );
}
