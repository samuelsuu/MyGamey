"use client";

import { useEffect } from "react";
import { Logo } from "@/components/layout/logo";
import { ErrorState } from "@/components/ui/feedback";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-seeds px-6">
      <Logo />
      <ErrorState
        title="Something went wrong"
        message={`We hit an unexpected problem.${error.digest ? ` (ref ${error.digest})` : ""} Your game progress is saved on the server.`}
        onRetry={reset}
        className="max-w-md bg-paper"
      />
    </main>
  );
}
