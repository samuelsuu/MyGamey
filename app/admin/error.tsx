"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/feedback";

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";
  return (
    <ErrorState
      title="This admin page couldn't load"
      message={`Please try again. If it keeps happening, check the server logs${digest ? ` (reference ${digest})` : ""}.`}
      onRetry={retry}
      className="mt-10"
    />
  );
}
