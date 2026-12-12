"use client";

import { useRouter } from "next/navigation";
import { useCallback, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "./actions";

/** Runs a server action with pending state, toast feedback and a router refresh on success. */
export function useAdminAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const run = useCallback(
    <T,>(action: () => Promise<ActionResult<T>>, successMessage?: string, onSuccess?: (data?: T) => void) =>
      new Promise<boolean>((resolve) => {
        startTransition(async () => {
          const result = await action();
          if (result.ok) {
            if (successMessage) toast.success(successMessage);
            onSuccess?.(result.data);
            router.refresh();
            resolve(true);
          } else {
            toast.error(result.error);
            resolve(false);
          }
        });
      }),
    [router],
  );

  return { run, pending };
}
