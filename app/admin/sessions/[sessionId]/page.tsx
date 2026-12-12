import { ArrowLeft, CheckCircle2, ListChecks } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/page-header";
import { GameTypeBadge, SessionStatusBadge } from "@/components/admin/status-badge";
import { ParticipantAvatar } from "@/components/game/participant-avatar";
import { WinnerPodium } from "@/components/game/winner-podium";
import { Card, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState } from "@/components/ui/feedback";
import { SessionControls } from "@/features/admin/components/session-controls";
import { getSessionParticipants, type SessionParticipantRow } from "@/services/admin-service";
import { requireAdminPage } from "@/services/auth-service";
import { getSessionResults } from "@/services/host-service";
import type { SessionStatus } from "@/types/game";
import { formatDate, formatPin, formatScore, timeAgo } from "@/utils/format";

export const metadata = { title: "Session details" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface SnapshotOption {
  index: number;
  label: string;
  is_correct: boolean;
}

export default async function AdminSessionDetailPage({ params }: PageProps<"/admin/sessions/[sessionId]">) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId)) notFound();
  const { supabase } = await requireAdminPage(`/admin/sessions/${sessionId}`);
  const [details, participants] = await Promise.all([getSessionResults(supabase, sessionId), getSessionParticipants(supabase, sessionId)]);
  if (!details) notFound();

  const { session, results, rounds } = details;
  const status = session.status as SessionStatus;
  const live = status === "waiting" || status === "active" || status === "paused";
  const participantIds = new Map(participants.map((p) => [p.id, p]));

  return (
    <>
      <Link href="/admin/sessions" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All sessions
      </Link>
      <AdminPageHeader
        eyebrow={session.event_name ?? "Session"}
        title={session.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <GameTypeBadge type={session.game_type} />
            <SessionStatusBadge status={status} />
            <span className="text-sm">
              PIN {formatPin(session.pin)} · created {formatDate(session.created_at)}
              {session.ended_at ? ` · ended ${formatDate(session.ended_at)}` : ""}
            </span>
          </span>
        }
        actions={live ? <SessionControls sessionId={session.id} title={session.title} /> : null}
      />

      {results.length > 0 ? (
        <section aria-labelledby="final-standings" className="stage mb-6 rounded-[var(--radius-card)] border-2 border-ink px-4 py-8 sm:px-8">
          <h2 id="final-standings" className="mb-6 text-center font-display text-2xl font-extrabold">
            Final standings
          </h2>
          <WinnerPodium
            celebrateOnMount={false}
            totalParticipants={details.participantCount}
            rows={results.map((r, i) => ({
              id: r.participant_id ?? `result-${i}`,
              name: r.display_name,
              score: r.final_score,
              rank: r.final_rank,
              avatarSeed: r.participant_id ? participantIds.get(r.participant_id)?.avatar_seed ?? i : i,
            }))}
          />
        </section>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card className="p-0 sm:p-0">
          <div className="px-5 pt-5 sm:px-6 sm:pt-6">
            <CardTitle>{results.length > 0 ? "Complete ranking" : "Participants"}</CardTitle>
            <p className="text-sm text-muted">{details.participantCount} joined</p>
          </div>
          {participants.length === 0 ? (
            <div className="p-5">
              <EmptyState title="Nobody joined" description="This session never had any players." />
            </div>
          ) : (
            <ParticipantTable participants={participants} gameType={session.game_type} live={live} />
          )}
        </Card>

        <Card>
          <CardTitle className="flex items-center gap-2">
            <ListChecks className="h-5 w-5 text-harvest" aria-hidden /> {session.game_type === "quiz" ? "Questions asked" : "Rounds"}
          </CardTitle>
          {rounds.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No rounds played yet.</p>
          ) : session.game_type === "quiz" ? (
            <ol className="mt-4 space-y-3">
              {rounds.map((r) => {
                const snapshot = r.question_snapshot as { prompt?: string; options?: SnapshotOption[] } | null;
                const correct = snapshot?.options?.find((o) => o.is_correct);
                return (
                  <li key={r.round_number} className="rounded-2xl border-2 border-ink/5 bg-white p-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted">Question {r.round_number}</p>
                    <p className="font-semibold">{snapshot?.prompt ?? "Question"}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      {correct ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#137a3f]">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> {correct.label}
                        </span>
                      ) : null}
                      <Badge>{r.answers} answers</Badge>
                    </p>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="mt-4 text-sm text-muted">
              Mode: <strong className="text-ink">{String(session.settings.mode ?? "reaction")}</strong> · {String(session.settings.duration_seconds ?? 90)}s ·{" "}
              {String(session.settings.lives ?? 3)} lives
            </p>
          )}
        </Card>
      </div>
    </>
  );
}

function ParticipantTable({ participants, gameType, live }: { participants: SessionParticipantRow[]; gameType: "quiz" | "color"; live: boolean }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <caption className="sr-only">Participants ranked by score</caption>
        <thead className="border-y-2 border-ink/10 bg-sun/20 text-xs uppercase tracking-wider">
          <tr>
            <th scope="col" className="px-4 py-2.5">#</th>
            <th scope="col" className="px-4 py-2.5">Player</th>
            <th scope="col" className="px-4 py-2.5 text-right">Score</th>
            <th scope="col" className="px-4 py-2.5 text-right">{gameType === "quiz" ? "Correct" : "Hits"}</th>
            {gameType === "color" ? <th scope="col" className="px-4 py-2.5 text-right">Lives</th> : null}
            <th scope="col" className="px-4 py-2.5">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y-2 divide-ink/5">
          {participants.map((p, i) => (
            <tr key={p.id} className={p.status === "removed" ? "opacity-50" : undefined}>
              <td className="px-4 py-2.5 font-display font-extrabold tabular">{p.status === "removed" ? "–" : p.rank ?? i + 1}</td>
              <th scope="row" className="px-4 py-2.5 font-semibold">
                <span className="flex items-center gap-2">
                  <ParticipantAvatar name={p.display_name} seed={p.avatar_seed} size="xs" />
                  <span className="truncate">{p.display_name}</span>
                </span>
              </th>
              <td className="px-4 py-2.5 text-right font-semibold tabular">{formatScore(p.score)}</td>
              <td className="px-4 py-2.5 text-right tabular">
                {p.correct_count}/{p.answered_count}
              </td>
              {gameType === "color" ? <td className="px-4 py-2.5 text-right tabular">{p.lives}</td> : null}
              <td className="whitespace-nowrap px-4 py-2.5 text-xs">
                {p.status !== "active" ? (
                  <Badge tone={p.status === "removed" ? "berry" : "neutral"}>{p.status}</Badge>
                ) : live ? (
                  p.connected ? (
                    <Badge tone="leaf">online</Badge>
                  ) : (
                    <span className="text-muted">seen {timeAgo(p.last_seen_at)}</span>
                  )
                ) : p.finished || gameType === "quiz" ? (
                  <Badge>finished</Badge>
                ) : (
                  <Badge>played</Badge>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
