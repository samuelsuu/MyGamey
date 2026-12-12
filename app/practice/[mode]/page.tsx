import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PracticeGame } from "@/features/color-game/components/practice-game";
import { MODE_INFO } from "@/features/color-game/engine";
import { colorModeSchema } from "@/lib/validation";

export async function generateMetadata(props: PageProps<"/practice/[mode]">): Promise<Metadata> {
  const { mode } = await props.params;
  const parsed = colorModeSchema.safeParse(mode);
  return { title: parsed.success ? `${MODE_INFO[parsed.data].title} – Practice` : "Practice" };
}

export default async function PracticeModePage(props: PageProps<"/practice/[mode]">) {
  const { mode } = await props.params;
  const parsed = colorModeSchema.safeParse(mode);
  if (!parsed.success) notFound();
  return <PracticeGame mode={parsed.data} />;
}
