"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { categorySchema } from "@/lib/validation";
import { createCategoryAction, deleteCategoryAction, updateCategoryAction } from "../actions";
import { useAdminAction } from "../use-admin-action";

type CategoryValues = z.infer<typeof categorySchema>;

export interface CategoryWithCount {
  id: string;
  name: string;
  slug: string;
  color: string;
  quiz_count: number;
}

const SWATCHES = ["#FF7A1A", "#FFC928", "#1FAE5B", "#E8436F", "#2F6FED", "#7B4DE0", "#14B8B0", "#17122B"];

function CategoryForm({
  initial,
  submitLabel,
  onSubmit,
  pending,
}: {
  initial: CategoryValues;
  submitLabel: string;
  onSubmit: (values: CategoryValues) => void;
  pending: boolean;
}) {
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<CategoryValues>({ resolver: zodResolver(categorySchema), defaultValues: initial });
  const color = useWatch({ control, name: "color" });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <Field label="Name" htmlFor="category-name" error={errors.name?.message}>
        <Input id="category-name" placeholder="e.g. Bible Trivia" aria-invalid={Boolean(errors.name)} {...register("name")} />
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Colour</legend>
        <div className="flex flex-wrap items-center gap-2">
          {SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              onClick={() => setValue("color", swatch, { shouldValidate: true })}
              aria-label={`Use colour ${swatch}`}
              aria-pressed={color.toLowerCase() === swatch.toLowerCase()}
              className="h-9 w-9 rounded-xl border-2 border-ink transition-transform aria-pressed:scale-110 aria-pressed:ring-2 aria-pressed:ring-ink aria-pressed:ring-offset-2"
              style={{ backgroundColor: swatch }}
            />
          ))}
          <label className="ml-1 inline-flex items-center gap-2 text-sm font-semibold">
            <span className="sr-only">Custom colour</span>
            <input type="color" className="h-9 w-12 cursor-pointer rounded-lg border-2 border-ink bg-white" {...register("color")} />
          </label>
        </div>
        {errors.color ? <p className="mt-1 text-sm font-medium text-berry">Pick a valid colour</p> : null}
      </fieldset>
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function CategoryManager({ categories }: { categories: CategoryWithCount[] }) {
  const { run, pending } = useAdminAction();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CategoryWithCount | null>(null);
  const [deleting, setDeleting] = useState<CategoryWithCount | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" aria-hidden /> New category
        </Button>
      </div>

      {categories.length === 0 ? (
        <EmptyState icon={<Tags aria-hidden />} title="No categories yet" description="Categories help hosts find the right quiz – try “Bible Trivia”, “Fun Facts” or “Youth Night”." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-2xl border-2 border-ink/10 bg-paper p-4">
              <span className="h-10 w-10 shrink-0 rounded-xl border-2 border-ink" style={{ backgroundColor: c.color }} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="text-xs text-muted">
                  {c.quiz_count} {c.quiz_count === 1 ? "quiz" : "quizzes"} · /{c.slug}
                </p>
              </div>
              <button type="button" onClick={() => setEditing(c)} className="grid h-9 w-9 place-items-center rounded-xl hover:bg-ink/5" aria-label={`Edit ${c.name}`}>
                <Pencil className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => setDeleting(c)} className="grid h-9 w-9 place-items-center rounded-xl text-berry hover:bg-berry/10" aria-label={`Delete ${c.name}`}>
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="New category">
        <CategoryForm
          initial={{ name: "", color: SWATCHES[0] }}
          submitLabel="Create category"
          pending={pending}
          onSubmit={async (values) => {
            if (await run(() => createCategoryAction(values), "Category created")) setCreating(false);
          }}
        />
      </Modal>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title="Edit category">
        {editing ? (
          <CategoryForm
            key={editing.id}
            initial={{ name: editing.name, color: editing.color }}
            submitLabel="Save changes"
            pending={pending}
            onSubmit={async (values) => {
              if (await run(() => updateCategoryAction(editing.id, values), "Category updated")) setEditing(null);
            }}
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete category?"
        message={
          deleting ? (
            <>
              <strong className="text-ink">{deleting.name}</strong> will be removed.{" "}
              {deleting.quiz_count > 0 ? `Its ${deleting.quiz_count} quiz(zes) will become uncategorised – they are not deleted.` : ""}
            </>
          ) : null
        }
        confirmLabel="Delete"
        loading={pending}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting && (await run(() => deleteCategoryAction(deleting.id), "Category deleted"))) setDeleting(null);
        }}
      />
    </div>
  );
}
