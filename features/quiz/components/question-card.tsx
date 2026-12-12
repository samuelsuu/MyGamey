import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

/** Question header: number/progress, prompt, optional image and a timer slot. */
export function QuestionCard({
  number,
  total,
  prompt,
  imageUrl,
  timer,
  points,
  size = "md",
  dark = true,
}: {
  number: number;
  total: number;
  prompt: string;
  imageUrl?: string | null;
  timer?: ReactNode;
  points?: number;
  size?: "md" | "lg";
  dark?: boolean;
}) {
  return (
    <div className="w-full">
      <div className="mb-3 flex items-center gap-3">
        <span className={cn("rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-widest", dark ? "bg-white/10" : "bg-ink/5")}>
          Question {number} / {total}
        </span>
        <div className={cn("h-1.5 flex-1 overflow-hidden rounded-full", dark ? "bg-white/10" : "bg-ink/10")} role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={number} aria-label="Quiz progress">
          <div className="h-full rounded-full bg-harvest" style={{ width: `${(number / Math.max(total, 1)) * 100}%` }} />
        </div>
        {points !== undefined ? (
          <span className={cn("text-xs font-bold", dark ? "text-white/60" : "text-muted")}>{points === 0 ? "No points" : `${points} pts`}</span>
        ) : null}
      </div>
      <div className={cn("flex items-start gap-4 rounded-3xl p-5", dark ? "bg-white text-ink" : "border-2 border-ink bg-white")}>
        <h2 className={cn("flex-1 text-balance font-display font-extrabold leading-tight", size === "lg" ? "text-3xl sm:text-5xl" : "text-2xl sm:text-3xl")}>
          {prompt}
        </h2>
        {timer}
      </div>
      {imageUrl ? (
        <div className={cn("relative mx-auto mt-4 w-full overflow-hidden rounded-3xl border-2 border-ink bg-white/5", size === "lg" ? "aspect-[16/9] max-w-3xl" : "aspect-video max-w-lg")}>
          <Image src={imageUrl} alt="" fill sizes="(max-width: 768px) 100vw, 768px" className="object-contain" unoptimized={!imageUrl.includes("/storage/v1/object/public/")} />
        </div>
      ) : null}
    </div>
  );
}
