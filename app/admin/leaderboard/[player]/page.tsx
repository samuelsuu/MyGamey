import { ArrowLeft, Crown, Flame, Gamepad2, Target, Trophy } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardStats } from "@/components/admin/dashboard-stats";
import { AdminPageHeader } from "@/components/admin/page-header";
import { GameTypeBadge } from "@/components/admin/status-badge";
import { EmptyState } from "@/components/ui/feedback";
import { getPlayerHistory } from "@/services/admin-service";
import { requireAdminPage } from "@/services/auth-service";
import { formatDate, formatScore } from "@/utils/format";

export const metadata = { title: "Player statistics" };

export default async function AdminPlayerPage({ params }: PageProps<"/admin/leaderboard/[player]">) {
  const { player } = await params;
  let key: string;
  try {
    key = decodeURIComponent(player).trim().toLowerCase();
  } catch {
    notFound();
  }
  if (!key || key.length > 24) notFound();

  const { supabase } = await requireAdminPage(`/admin/leaderboard/${player}`);
  const history = await getPlayerHistory(supabase, key);
  const name = history[0]?.display_name ?? key;

  const wins = history.filter((r) => r.final_rank === 1).length;
  const total = history.reduce((s, r) => s + r.final_score, 0);
  const best = history.reduce((m, r) => Math.max(m, r.final_score), 0);
  const bestStreak = history.reduce((m, r) => Math.max(m, r.best_streak), 0);
  const answered = history.reduce((s, r) => s + r.answered_count, 0);
  const correct = history.reduce((s, r) => s + r.correct_count, 0);

  return (
    <>
      <Link href="/admin/leaderboard" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Leaderboard
      </Link>
      <AdminPageHeader eyebrow="Player" title={name} description={`Results recorded under the name “${name}” (matched case-insensitively).`} />

      {history.length === 0 ? (
        <EmptyState title="No results for this player" description="They may have played only in games that haven't finished yet." />
      ) : (
        <>
          <DashboardStats
            stats={[
              { label: "Games", value: history.length, icon: Gamepad2, tone: "sky" },
              { label: "Wins", value: wins, icon: Crown, tone: "sun", hint: `${Math.round((wins / history.length) * 100)}% win rate` },
              { label: "Total score", value: total, icon: Trophy, tone: "harvest", hint: `Best ${formatScore(best)}` },
              {
                label: "Accuracy",
                value: answered ? `${Math.round((correct / answered) * 100)}%` : "—",
                icon: Target,
                tone: "leaf",
                hint: `Best streak ${bestStreak}`,
              },
            ]}
          />

          <h2 className="mb-3 mt-8 font-display text-xl font-extrabold">Game history</h2>
          <ul className="space-y-2">
            {history.map((r) => (
              <li key={r.id}>
                <Link href={`/admin/sessions/${r.session.id}`} className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-ink/10 bg-paper p-4 hover:border-ink">
                  <span className="grid h-10 w-10 place-items-center rounded-xl border-2 border-ink bg-sun font-display font-extrabold tabular" aria-label={`Finished rank ${r.final_rank}`}>
                    {r.final_rank}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{r.session.title}</p>
                    <p className="text-xs text-muted">
                      {formatDate(r.session.ended_at)}
                      {r.session.event_name ? ` · ${r.session.event_name}` : ""} · {r.correct_count}/{r.answered_count} correct
                    </p>
                  </div>
                  <GameTypeBadge type={r.session.game_type} />
                  {r.best_streak >= 3 ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-harvest-dark">
                      <Flame className="h-3.5 w-3.5" aria-hidden /> {r.best_streak}
                    </span>
                  ) : null}
                  <span className="min-w-[4rem] text-right font-display text-lg font-extrabold tabular">{formatScore(r.final_score)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
