"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ArrowUp, Flame, Minus } from "lucide-react";
import { rankMovement, scoreGain } from "@/lib/leaderboard";
import { cn } from "@/utils/cn";
import { formatScore } from "@/utils/format";
import { ParticipantAvatar } from "./participant-avatar";

export interface LeaderboardRow {
  id: string;
  name: string;
  score: number;
  rank: number;
  previousRank?: number | null;
  previousScore?: number | null;
  avatarSeed?: number;
  streak?: number;
  meta?: string;
}

const RANK_STYLES: Record<number, string> = {
  1: "bg-sun text-ink",
  2: "bg-[#dfe3ee] text-ink",
  3: "bg-[#f0b27a] text-ink",
};

/** Animated ranking list: rows glide to their new positions; shows movement and gains. */
export function Leaderboard({
  rows,
  highlightId,
  limit = 10,
  dark = true,
  showGains = true,
  title,
  className,
  emptyLabel = "No scores yet",
}: {
  rows: LeaderboardRow[];
  highlightId?: string | null;
  limit?: number;
  dark?: boolean;
  showGains?: boolean;
  title?: string;
  className?: string;
  emptyLabel?: string;
}) {
  const visible = rows.slice(0, limit);
  const me = highlightId ? rows.find((r) => r.id === highlightId) : undefined;
  const meOutside = me && !visible.some((r) => r.id === me.id);

  return (
    <section className={cn("w-full", className)} aria-label={title ?? "Leaderboard"}>
      {title ? <h2 className="mb-4 font-display text-2xl font-extrabold sm:text-3xl">{title}</h2> : null}
      {visible.length === 0 ? (
        <p className={cn("rounded-2xl px-4 py-8 text-center text-sm", dark ? "bg-white/5 text-white/60" : "bg-ink/5 text-muted")}>
          {emptyLabel}
        </p>
      ) : (
        <ol className="space-y-2">
          <AnimatePresence initial={false}>
            {visible.map((row, i) => (
              <Row key={row.id} row={row} index={i} dark={dark} highlighted={row.id === highlightId} showGains={showGains} />
            ))}
          </AnimatePresence>
          {meOutside ? (
            <>
              <li aria-hidden className={cn("text-center text-lg leading-none", dark ? "text-white/40" : "text-ink/30")}>
                ⋯
              </li>
              <Row row={me} index={visible.length} dark={dark} highlighted showGains={showGains} />
            </>
          ) : null}
        </ol>
      )}
    </section>
  );
}

function Row({
  row,
  index,
  dark,
  highlighted,
  showGains,
}: {
  row: LeaderboardRow;
  index: number;
  dark: boolean;
  highlighted: boolean;
  showGains: boolean;
}) {
  const movement = rankMovement(row.rank, row.previousRank);
  const gain = scoreGain(row.score, row.previousScore);
  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ type: "spring", stiffness: 380, damping: 34, delay: Math.min(index * 0.04, 0.4) }}
      className={cn(
        "flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5 sm:px-4",
        dark ? "border-white/10 bg-white/[0.06]" : "border-ink/10 bg-white",
        highlighted && (dark ? "border-sun bg-sun/15" : "border-ink bg-sun/30"),
      )}
    >
      <span
        className={cn(
          "grid h-9 w-9 shrink-0 place-items-center rounded-xl font-display text-lg font-extrabold tabular",
          RANK_STYLES[row.rank] ?? (dark ? "bg-white/10 text-white" : "bg-ink/5 text-ink"),
        )}
      >
        {row.rank}
      </span>
      {row.avatarSeed !== undefined ? <ParticipantAvatar name={row.name} seed={row.avatarSeed} size="sm" /> : null}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">
          {row.name}
          {highlighted ? <span className="ml-2 text-xs font-bold uppercase opacity-70">You</span> : null}
        </p>
        {row.meta ? <p className={cn("truncate text-xs", dark ? "text-white/50" : "text-muted")}>{row.meta}</p> : null}
      </div>
      {row.streak && row.streak >= 3 ? (
        <span className="hidden items-center gap-0.5 text-xs font-bold text-harvest sm:inline-flex" title={`${row.streak} in a row`}>
          <Flame className="h-4 w-4" aria-hidden />
          {row.streak}
        </span>
      ) : null}
      {showGains && gain > 0 ? (
        <span className="hidden rounded-full bg-leaf/20 px-2 py-0.5 text-xs font-bold text-leaf sm:inline">+{formatScore(gain)}</span>
      ) : null}
      <span className="w-6 shrink-0" aria-label={movement > 0 ? `Up ${movement}` : movement < 0 ? `Down ${-movement}` : "No change"}>
        {movement > 0 ? (
          <ArrowUp className="h-4 w-4 text-leaf" />
        ) : movement < 0 ? (
          <ArrowDown className="h-4 w-4 text-berry" />
        ) : (
          <Minus className={cn("h-4 w-4", dark ? "text-white/25" : "text-ink/20")} />
        )}
      </span>
      <span className="min-w-[4.5rem] text-right font-display text-lg font-extrabold tabular">{formatScore(row.score)}</span>
    </motion.li>
  );
}
