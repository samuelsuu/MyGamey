import { Crown, Filter, Medal, Trophy } from "lucide-react";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/page-header";
import { GameTypeBadge } from "@/components/admin/status-badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import {
  getHighestScores,
  getTopPlayers,
  listEventNames,
  type LeaderboardFilters,
  type PlayerAggregate,
} from "@/services/admin-service";
import { requireAdminPage } from "@/services/auth-service";
import { formatDate, formatScore } from "@/utils/format";

export const metadata = { title: "Leaderboard" };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function str(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

export default async function AdminLeaderboardPage({ searchParams }: PageProps<"/admin/leaderboard">) {
  const { supabase } = await requireAdminPage("/admin/leaderboard");
  const params = await searchParams;
  const type = str(params.type);
  const filters: LeaderboardFilters = {
    gameType: type === "quiz" || type === "color" ? type : undefined,
    from: DATE.test(str(params.from)) ? str(params.from) : undefined,
    to: DATE.test(str(params.to)) ? str(params.to) : undefined,
    event: str(params.event).slice(0, 80) || undefined,
  };
  const filtered = Boolean(filters.gameType || filters.from || filters.to || filters.event);

  const [players, highest, events] = await Promise.all([
    getTopPlayers(supabase, filters, 50),
    getHighestScores(supabase, filters, 10),
    listEventNames(supabase),
  ]);

  return (
    <>
      <AdminPageHeader
        eyebrow="Players"
        title="Leaderboard"
        description="Standings across completed games. Players join without accounts, so a player is identified by their display name."
      />

      <form className="mb-6 grid gap-3 rounded-[var(--radius-card)] border-2 border-ink bg-paper p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto] lg:items-end" aria-label="Leaderboard filters">
        <FilterField id="lb-type" label="Game">
          <Select id="lb-type" name="type" defaultValue={filters.gameType ?? ""}>
            <option value="">All games</option>
            <option value="quiz">Harvest Quiz</option>
            <option value="color">Pick the Color</option>
          </Select>
        </FilterField>
        <FilterField id="lb-event" label="Event">
          <Select id="lb-event" name="event" defaultValue={filters.event ?? ""}>
            <option value="">All events</option>
            {events.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </Select>
        </FilterField>
        <FilterField id="lb-from" label="From">
          <Input id="lb-from" type="date" name="from" defaultValue={filters.from ?? ""} />
        </FilterField>
        <FilterField id="lb-to" label="To">
          <Input id="lb-to" type="date" name="to" defaultValue={filters.to ?? ""} />
        </FilterField>
        <div className="flex gap-2">
          <Button type="submit" variant="dark" className="h-12">
            <Filter className="h-4 w-4" aria-hidden /> Apply
          </Button>
          {filtered ? (
            <ButtonLink href="/admin/leaderboard" variant="ghost" className="h-12">
              Reset
            </ButtonLink>
          ) : null}
        </div>
      </form>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card className="p-0 sm:p-0">
          <div className="px-5 pt-5 sm:px-6 sm:pt-6">
            <CardTitle className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-harvest" aria-hidden /> Top players
            </CardTitle>
          </div>
          {players.length === 0 ? (
            <div className="p-5">
              <EmptyState title="No results yet" description={filtered ? "Nothing matches these filters." : "Standings appear once games are completed."} />
            </div>
          ) : (
            <PlayersTable players={players} />
          )}
        </Card>

        <Card>
          <CardTitle className="flex items-center gap-2">
            <Medal className="h-5 w-5 text-grape" aria-hidden /> Highest single scores
          </CardTitle>
          {highest.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No completed games match.</p>
          ) : (
            <ol className="mt-4 space-y-2">
              {highest.map((r, i) => (
                <li key={r.id}>
                  <Link href={`/admin/sessions/${r.session.id}`} className="flex items-center gap-3 rounded-xl border-2 border-ink/5 bg-white px-3 py-2.5 hover:border-ink">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-sun/40 font-display font-extrabold tabular">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1 truncate font-semibold">
                        {r.final_rank === 1 ? <Crown className="h-3.5 w-3.5 text-harvest" aria-label="Won this game" /> : null}
                        {r.display_name}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {r.session.title} · {formatDate(r.session.ended_at, "d MMM yyyy")}
                      </p>
                    </div>
                    <span className="font-display font-extrabold tabular">{formatScore(r.final_score)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          {highest[0] ? (
            <p className="mt-3 flex items-center gap-2 text-xs text-muted">
              Top score from <GameTypeBadge type={highest[0].session.game_type} />
            </p>
          ) : null}
        </Card>
      </div>
    </>
  );
}

function FilterField({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs font-bold uppercase tracking-wider text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

function PlayersTable({ players }: { players: PlayerAggregate[] }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">Top players by total score</caption>
        <thead className="border-y-2 border-ink/10 bg-sun/20 text-xs uppercase tracking-wider">
          <tr>
            <th scope="col" className="px-4 py-2.5">#</th>
            <th scope="col" className="px-4 py-2.5">Player</th>
            <th scope="col" className="px-4 py-2.5 text-right">Games</th>
            <th scope="col" className="px-4 py-2.5 text-right">Wins</th>
            <th scope="col" className="px-4 py-2.5 text-right">Total</th>
            <th scope="col" className="px-4 py-2.5 text-right">Best</th>
            <th scope="col" className="px-4 py-2.5 text-right">Average</th>
            <th scope="col" className="px-4 py-2.5">Last played</th>
          </tr>
        </thead>
        <tbody className="divide-y-2 divide-ink/5">
          {players.map((p, i) => (
            <tr key={p.player_key} className="hover:bg-cream/60">
              <td className="px-4 py-2.5 font-display font-extrabold tabular">{i + 1}</td>
              <th scope="row" className="px-4 py-2.5 font-semibold">
                <Link href={`/admin/leaderboard/${encodeURIComponent(p.player_key)}`} className="underline decoration-ink/20 decoration-2 underline-offset-4 hover:decoration-ink">
                  {p.display_name}
                </Link>
              </th>
              <td className="px-4 py-2.5 text-right tabular">{p.games_played}</td>
              <td className="px-4 py-2.5 text-right tabular">{p.wins}</td>
              <td className="px-4 py-2.5 text-right font-semibold tabular">{formatScore(p.total_score)}</td>
              <td className="px-4 py-2.5 text-right tabular">{formatScore(p.best_score)}</td>
              <td className="px-4 py-2.5 text-right tabular">{formatScore(p.avg_score)}</td>
              <td className="whitespace-nowrap px-4 py-2.5 text-muted">{formatDate(p.last_played, "d MMM yyyy")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
