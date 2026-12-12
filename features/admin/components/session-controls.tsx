"use client";

import { Ban, ExternalLink, Flag } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/modal";
import { cancelSessionAction, endSessionAction } from "../actions";
import { useAdminAction } from "../use-admin-action";

/** Moderation controls for a live session: open host view, end (keeps results) or cancel. */
export function SessionControls({ sessionId, title, compact = false }: { sessionId: string; title: string; compact?: boolean }) {
  const { run, pending } = useAdminAction();
  const [confirm, setConfirm] = useState<"end" | "cancel" | null>(null);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href={`/host/sessions/${sessionId}`} className={buttonClasses("outline", "sm")} aria-label={`Open live control for ${title}`}>
        <ExternalLink className="h-4 w-4" aria-hidden /> {compact ? "Open" : "Live control"}
      </Link>
      <Button size="sm" variant="sun" disabled={pending} onClick={() => setConfirm("end")} aria-label={`End ${title}`}>
        <Flag className="h-4 w-4" aria-hidden /> End
      </Button>
      <Button size="sm" variant="danger" disabled={pending} onClick={() => setConfirm("cancel")} aria-label={`Cancel ${title}`}>
        <Ban className="h-4 w-4" aria-hidden /> Cancel
      </Button>
      <ConfirmDialog
        open={confirm !== null}
        tone={confirm === "end" ? "primary" : "danger"}
        title={confirm === "end" ? "End this game now?" : "Cancel this game?"}
        message={
          confirm === "end"
            ? "The game finishes immediately and final standings are saved to history. Players see the results screen."
            : "Use this for abandoned or inappropriate sessions. The game stops immediately and no final standings are recorded."
        }
        confirmLabel={confirm === "end" ? "End game" : "Cancel game"}
        loading={pending}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          const ok = await run(
            () => (confirm === "end" ? endSessionAction(sessionId) : cancelSessionAction(sessionId)),
            confirm === "end" ? "Game ended" : "Game cancelled",
          );
          if (ok) setConfirm(null);
        }}
      />
    </div>
  );
}
