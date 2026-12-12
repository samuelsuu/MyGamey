import type { LucideIcon } from "lucide-react";
import { cn } from "@/utils/cn";
import { formatScore } from "@/utils/format";

export interface StatTile {
  label: string;
  value: number | string;
  hint?: string;
  icon: LucideIcon;
  tone: "harvest" | "sun" | "leaf" | "berry" | "sky" | "grape";
}

const TONES: Record<StatTile["tone"], string> = {
  harvest: "bg-harvest text-ink",
  sun: "bg-sun text-ink",
  leaf: "bg-leaf text-white",
  berry: "bg-berry text-white",
  sky: "bg-sky text-white",
  grape: "bg-grape text-white",
};

/** Headline KPI tiles for the admin overview. */
export function DashboardStats({ stats, className }: { stats: StatTile[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4", className)}>
      {stats.map(({ label, value, hint, icon: Icon, tone }, i) => (
        <div
          key={label}
          className={cn(
            "relative overflow-hidden rounded-[var(--radius-card)] border-2 border-ink bg-paper p-4 sm:p-5",
            i % 2 === 0 ? "sm:-rotate-[0.4deg]" : "sm:rotate-[0.4deg]",
          )}
        >
          <span className={cn("mb-3 grid h-10 w-10 place-items-center rounded-xl border-2 border-ink", TONES[tone])}>
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <dt className="text-xs font-bold uppercase tracking-wider text-muted">{label}</dt>
          <dd className="mt-1 font-display text-3xl font-extrabold tabular sm:text-4xl">
            {typeof value === "number" ? formatScore(value) : value}
          </dd>
          {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
        </div>
      ))}
    </dl>
  );
}
