import { format, subDays } from "date-fns";

/** Participants joined per day over the last 14 days – plain CSS bars, no chart library. */
export function ParticipantsChart({ data }: { data: { day: string; count: number }[] }) {
  const counts = new Map(data.map((d) => [d.day.slice(0, 10), d.count]));
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = subDays(new Date(), 13 - i);
    const key = format(date, "yyyy-MM-dd");
    return { key, label: format(date, "d MMM"), short: format(date, "EEEEE"), count: counts.get(key) ?? 0 };
  });
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((sum, d) => sum + d.count, 0);

  return (
    <figure>
      <figcaption className="sr-only">Participants joined per day for the last 14 days, {total} in total.</figcaption>
      <div className="flex h-40 items-end gap-1.5 sm:gap-2" role="list">
        {days.map((d) => (
          <div key={d.key} role="listitem" className="group flex h-full flex-1 flex-col items-center justify-end gap-1" aria-label={`${d.label}: ${d.count} participants`}>
            <span className="text-[10px] font-bold tabular text-muted opacity-0 transition-opacity group-hover:opacity-100">{d.count}</span>
            <div
              className="w-full rounded-t-lg border-2 border-b-0 border-ink bg-harvest transition-colors group-hover:bg-sun"
              style={{ height: `${Math.max(d.count ? 6 : 2, (d.count / max) * 100)}%`, opacity: d.count ? 1 : 0.25 }}
            />
            <span className="text-[10px] font-semibold text-muted">{d.short}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}
