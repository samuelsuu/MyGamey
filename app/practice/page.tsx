import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { PracticeModeList } from "@/features/color-game/components/practice-mode-list";

export const metadata: Metadata = {
  title: "Practice – Pick the Color",
  description: "Warm up solo with Color Reaction, Color Memory and Reverse Color.",
};

export default function PracticePage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1 bg-seeds">
        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <p className="text-xs font-extrabold uppercase tracking-[0.22em] text-harvest-dark">Pick the Color · Solo practice</p>
          <h1 className="mt-2 max-w-2xl font-display text-4xl font-extrabold leading-tight sm:text-5xl">Sharpen your eyes before game night.</h1>
          <p className="mt-3 max-w-xl text-lg text-muted">
            No sign-up needed. Pick a mode, beat your best score, then bring those reflexes to the live competition.
          </p>
          <div className="mt-10">
            <PracticeModeList />
          </div>
          <p className="mt-10 text-sm text-muted">
            Got a game PIN?{" "}
            <Link href="/join" className="font-semibold text-ink underline decoration-2 underline-offset-4">
              Join a live game
            </Link>{" "}
            ·{" "}
            <Link href="/" className="font-semibold text-ink underline decoration-2 underline-offset-4">
              Back home
            </Link>
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
