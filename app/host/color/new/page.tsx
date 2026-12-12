import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ColorSessionForm } from "@/features/color-game/components/color-session-form";
import { colorModeSchema } from "@/lib/validation";
import { requireStaffPage } from "@/services/auth-service";

export const metadata: Metadata = { title: "New Pick the Color game" };

export default async function NewColorSessionPage(props: PageProps<"/host/color/new">) {
  await requireStaffPage("/host/color/new");
  const { mode } = await props.searchParams;
  const parsed = colorModeSchema.safeParse(Array.isArray(mode) ? mode[0] : mode);

  return (
    <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
      <Link href="/host" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Host dashboard
      </Link>
      <p className="mt-4 text-xs font-extrabold uppercase tracking-[0.22em] text-harvest-dark">Pick the Color</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold sm:text-4xl">Set up a colour competition</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Everyone plays at the same time on their own phone. Challenges come from the server, so every tap is judged fairly.
      </p>
      <div className="mt-8">
        <ColorSessionForm initialMode={parsed.success ? parsed.data : "reaction"} />
      </div>
    </main>
  );
}
