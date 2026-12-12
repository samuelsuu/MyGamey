"use client";

import { Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Field, Input, Select, Switch } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { apiFetch } from "@/lib/http";

/** "Host live" – creates a session for a quiz (fresh PIN) and opens the host screen. */
export function StartQuizButton({ quizId, quizTitle, size = "sm" }: { quizId: string; quizTitle: string; size?: "sm" | "md" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [eventName, setEventName] = useState("");
  const [lateJoin, setLateJoin] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [revealSeconds, setRevealSeconds] = useState(5);
  const [leaderboardSeconds, setLeaderboardSeconds] = useState(6);
  const [timeLimit, setTimeLimit] = useState<number | null>(6);
  const [scoringMode, setScoringMode] = useState<"first_correct" | "speed">("first_correct");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setLoading(true);
    setError(null);
    try {
      const { sessionId } = await apiFetch<{ sessionId: string }>("/api/host/sessions", {
        method: "POST",
        body: JSON.stringify({
          gameType: "quiz",
          quizId,
          eventName: eventName.trim() || undefined,
          settings: {
            allow_late_join: lateJoin,
            auto_advance: autoAdvance,
            reveal_seconds: revealSeconds,
            leaderboard_seconds: leaderboardSeconds,
            time_limit_seconds: timeLimit,
            scoring_mode: scoringMode,
          },
        }),
      });
      router.push(`/host/sessions/${sessionId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start the game");
      setLoading(false);
    }
  }

  return (
    <>
      <Button size={size} onClick={() => setOpen(true)}>
        <Play className="h-4 w-4" aria-hidden /> Host live
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Start a live game">
        <p className="text-sm text-muted">
          You&apos;re about to open <strong className="text-ink">{quizTitle}</strong>. A game PIN and QR code will appear for players to join.
        </p>
        <div className="mt-5 space-y-4">
          <Field label="Event name (optional)" htmlFor="event-name" hint="Groups results on the leaderboard, e.g. “Youth Night – March”.">
            <Input id="event-name" value={eventName} maxLength={80} onChange={(e) => setEventName(e.target.value)} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Time to answer" htmlFor="time-limit">
              <Select id="time-limit" value={timeLimit ?? ""} onChange={(e) => setTimeLimit(e.target.value ? Number(e.target.value) : null)}>
                {[5, 6, 8, 10, 15, 20, 30].map((s) => (
                  <option key={s} value={s}>
                    {s} seconds
                  </option>
                ))}
                <option value="">Each question&apos;s own timer</option>
              </Select>
            </Field>
            <Field label="Scoring" htmlFor="scoring-mode">
              <Select id="scoring-mode" value={scoringMode} onChange={(e) => setScoringMode(e.target.value as "first_correct" | "speed")}>
                <option value="first_correct">First correct answer takes the points</option>
                <option value="speed">Everyone correct scores (faster = more)</option>
              </Select>
            </Field>
          </div>
          <div className="flex items-center justify-between gap-4 rounded-2xl bg-ink/[0.03] p-3">
            <label htmlFor="late-join" className="text-sm">
              <span className="block font-semibold">Allow late joiners</span>
              <span className="text-muted">Players can join after the game has started.</span>
            </label>
            <Switch id="late-join" checked={lateJoin} onChange={setLateJoin} label="Allow late joiners" />
          </div>
          <div className="space-y-3 rounded-2xl bg-ink/[0.03] p-3">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="auto-advance" className="text-sm">
                <span className="block font-semibold">Auto-advance</span>
                <span className="text-muted">When the timer ends, show the answer, then the leaderboard, then the next question – automatically.</span>
              </label>
              <Switch id="auto-advance" checked={autoAdvance} onChange={setAutoAdvance} label="Auto-advance" />
            </div>
            {autoAdvance ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Show answer for" htmlFor="reveal-seconds">
                  <Select id="reveal-seconds" value={revealSeconds} onChange={(e) => setRevealSeconds(Number(e.target.value))}>
                    {[3, 5, 8, 10, 15].map((s) => (
                      <option key={s} value={s}>
                        {s} seconds
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Show leaderboard for" htmlFor="leaderboard-seconds">
                  <Select id="leaderboard-seconds" value={leaderboardSeconds} onChange={(e) => setLeaderboardSeconds(Number(e.target.value))}>
                    {[3, 6, 8, 10, 15].map((s) => (
                      <option key={s} value={s}>
                        {s} seconds
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            ) : (
              <p className="text-xs text-muted">You&apos;ll move the game on yourself with the Next button (or Space bar).</p>
            )}
          </div>
          {error ? <Notice tone="error">{error}</Notice> : null}
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => void start()} loading={loading}>
            <Play className="h-4 w-4" aria-hidden /> Open lobby
          </Button>
        </div>
      </Modal>
    </>
  );
}
