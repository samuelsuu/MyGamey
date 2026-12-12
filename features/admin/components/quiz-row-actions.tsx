"use client";

import { Copy, Eye, EyeOff, Pencil, PlayCircle, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/modal";
import { deleteQuizAction, duplicateQuizAction, setQuizPublishedAction } from "../actions";
import { useAdminAction } from "../use-admin-action";

/** Per-quiz moderation controls: publish toggle, edit, preview, duplicate, delete. */
export function QuizRowActions({ quizId, title, published }: { quizId: string; title: string; published: boolean }) {
  const { run, pending } = useAdminAction();
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button
        size="sm"
        variant={published ? "outline" : "sun"}
        disabled={pending}
        onClick={() => run(() => setQuizPublishedAction(quizId, !published), published ? "Quiz unpublished" : "Quiz published")}
        aria-label={published ? `Unpublish ${title}` : `Publish ${title}`}
      >
        {published ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
        {published ? "Unpublish" : "Publish"}
      </Button>
      <Link href={`/host/quizzes/${quizId}/edit`} className="grid h-9 w-9 place-items-center rounded-xl hover:bg-ink/5" aria-label={`Edit ${title}`} title="Edit">
        <Pencil className="h-4 w-4" />
      </Link>
      <Link href={`/host/quizzes/${quizId}/preview`} className="grid h-9 w-9 place-items-center rounded-xl hover:bg-ink/5" aria-label={`Preview ${title}`} title="Preview">
        <PlayCircle className="h-4 w-4" />
      </Link>
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => duplicateQuizAction(quizId), "Quiz duplicated")}
        className="grid h-9 w-9 place-items-center rounded-xl hover:bg-ink/5 disabled:opacity-50"
        aria-label={`Duplicate ${title}`}
        title="Duplicate"
      >
        <Copy className="h-4 w-4" />
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => setConfirmDelete(true)}
        className="grid h-9 w-9 place-items-center rounded-xl text-berry hover:bg-berry/10 disabled:opacity-50"
        aria-label={`Delete ${title}`}
        title="Delete"
      >
        <Trash2 className="h-4 w-4" />
      </button>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this quiz?"
        message={
          <>
            <strong className="text-ink">{title}</strong> and all of its questions will be permanently deleted. Results of games already played stay in history.
          </>
        }
        confirmLabel="Delete quiz"
        loading={pending}
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          const ok = await run(() => deleteQuizAction(quizId), "Quiz deleted");
          if (ok) setConfirmDelete(false);
        }}
      />
    </div>
  );
}
