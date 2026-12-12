import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/layout/logo";
import { FullScreenLoader } from "@/components/ui/spinner";
import { JoinFlow } from "@/features/lobby/components/join-flow";

export const metadata: Metadata = { title: "Join a game" };

export default function JoinPage() {
  return (
    <main id="main" className="flex min-h-dvh flex-col bg-seeds">
      <div className="mx-auto flex w-full max-w-md items-center justify-between px-5 pt-5">
        <Logo />
      </div>
      <Suspense fallback={<FullScreenLoader />}>
        <JoinFlow />
      </Suspense>
    </main>
  );
}
