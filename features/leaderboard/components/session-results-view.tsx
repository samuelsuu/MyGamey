import { ArrowLeft, Brain, Palette } from "lucide-react";
import Link from "next/link";
import { WinnerPodium } from "@/components/game/winner-podium";
import { Badge, EmptyState } from "@/components/ui/feedback";
import type { SessionResults } from "@/services/host-service";
import { formatDate, formatScore } from "@/utils/format";

interface SnapshotOption {
  index: number;
  label: string;
  is_correct: boolean;
}

/** Final standings + per-question summary for a finished session (host and admin views). */
export function SessionResultsView({ data, backHref }: { data: SessionResults; backHref: string }) {
  const { session, results, rounds, participantCount } = data;
  const rows = results.map((r, i) => ({
    id: r.participant_id ?? `r-${i}`,
    name: r.display_name,
    score: r.final_score,
    rank: r.final_rank,
    avatarSeed: r.display_name.length * 97 + i,
  }));
  const mode = typeof session.settings.mode === "string" ? session.settings.mode : null;

  return (
    <div className="space-y-8">
      <Link href={backHref} className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back
      </Link>
      <header className="flex flex-wrap items-start gap-4">
        <span className={`grid h-14 w-14 place-items-center rounded-2xl border-2 border-ink ${session.game_type === "quiz" ? "bg-harvest" : "bg-grape text-white"}`}>
          {session.game_type === "quiz" ? <Brain className="h-7 w-7" aria-hidden /> : <Palette className="h-7 w-7" aria-hidden />}
        </span>
        <div className="flex-1">
          <h1 className="font-display text-4xl font-extrabold">{session.title}</h1>
          <p className="text-muted">
            {formatDate(session.ended_at ?? session.created_at)} · PIN {session.pin}
            {session.event_name ? ` · ${session.event_name}` : ""}
            {mode ? ` · ${mode} mode` : ""}
          </p>
        </div>
        <Badge tone={session.status === "completed" ? "leaf" : session.status === "cancelled" ? "berry" : "sky"}>{session.status}</Badge>
      </header>

      {results.length === 0 ? (
        <EmptyState
          title={session.status === "cancelled" ? "This game was cancelled" : "No results recorded"}
          description={session.status === "cancelled" ? "Cancelled games don't produce final standings." : "Results are written when a game completes."}
        />
      ) : (
        <>
          <div className="stage rounded-[2rem] border-2 border-ink px-4 py-8">
            <WinnerPodium rows={rows} totalParticipants={participantCount} celebrateOnMount={false} />
          </div>
          <div className="overflow-x-auto rounded-[var(--radius-card)] border-2 border-ink bg-paper">
            <table className="w-full min-w-[560px] text-left text-sm">
              <caption className="sr-only">Final standings</caption>
              <thead className="border-b-2 border-ink/10 text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3">Rank</th>
                  <th scope="col" className="px-4 py-3">Player</th>
                  <th scope="col" className="px-4 py-3 text-right">Score</th>
                  <th scope="col" className="px-4 py-3 text-right">Correct</th>
                  <th scope="col" className="px-4 py-3 text-right">Answered</th>
                  <th scope="col" className="px-4 py-3 text-right">Best streak</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={r.participant_id ?? i} className="border-b border-ink/5 last:border-0">
                    <td className="px-4 py-3 font-display font-extrabold">{r.final_rank}</td>
                    <th scope="row" className="px-4 py-3 font-semibold">{r.display_name}</th>
                    <td className="px-4 py-3 text-right font-display font-extrabold tabular">{formatScore(r.final_score)}</td>
                    <td className="px-4 py-3 text-right tabular">{r.correct_count}</td>
                    <td className="px-4 py-3 text-right tabular">{r.answered_count}</td>
                    <td className="px-4 py-3 text-right tabular">{r.best_streak}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {rounds.some((r) => r.question_snapshot) ? (
        <section aria-labelledby="questions-summary">
          <h2 id="questions-summary" className="mb-3 font-display text-2xl font-extrabold">
            Questions
          </h2>
          <ol className="space-y-2">
            {rounds.map((r) => {
              const snap = r.question_snapshot as { prompt?: string; options?: SnapshotOption[] } | null;
              const correct = snap?.options?.find((o) => o.is_correct)?.label;
              return (
                <li key={r.round_number} className="rounded-2xl border-2 border-ink/10 bg-white p-4">
                  <p className="font-semibold">
                    {r.round_number}. {snap?.prompt ?? "Question"}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    Answer: <span className="font-semibold text-ink">{correct ?? "—"}</span> · {r.answers} {r.answers === 1 ? "response" : "responses"}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
