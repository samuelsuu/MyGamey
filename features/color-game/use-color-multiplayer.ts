"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { playerApi } from "@/features/lobby/player-api";
import { ApiError } from "@/lib/http";
import { playSound } from "@/lib/sound";
import type { ColorChallengeDTO, ParticipantState } from "@/types/game";
import type { ChallengeSelection } from "./engine";
import type { ActiveChallenge, ChallengeFeedback, HudStats } from "./types";

const FEEDBACK_MS = 700;
const RETRY_MS = 1500;
/** Wait past the server's 300 ms grace before asking for the next challenge after a timeout. */
export const EXPIRE_GRACE_MS = 450;

function toActive(dto: ColorChallengeDTO): ActiveChallenge {
  const issuedAt = Date.parse(dto.issued_at);
  return {
    id: dto.id,
    mode: dto.mode,
    level: dto.level,
    payload: dto.payload,
    issuedAt,
    displayMs: dto.display_ms,
    inputOpensAt: issuedAt + dto.display_ms,
    inputEndsAt: Date.parse(dto.expires_at),
  };
}

const RESYNC_CODES = new Set(["game_paused", "game_not_active", "time_up", "participant_inactive", "round_not_started", "invalid_token"]);
const NEXT_CODES = new Set(["already_answered", "challenge_not_found", "stale_level"]);

/**
 * Multiplayer colour loop. The server generates every challenge and judges every answer;
 * this hook only sequences requests, guards against double submits and keeps the HUD fresh.
 */
export function useColorMultiplayer({
  sessionId,
  token,
  state,
  now,
  refresh,
}: {
  sessionId: string;
  token: string;
  state: ParticipantState;
  now: () => number;
  refresh: () => Promise<void>;
}) {
  const maxLives = state.session.settings.lives ?? 3;
  const round = state.color?.round ?? null;
  const startsAt = round ? Date.parse(round.started_at) : 0;
  const endsAt = round ? Date.parse(round.ends_at) : 0;
  const paused = state.session.status === "paused" || Boolean(round?.paused_at);

  const [challenge, setChallenge] = useState<ActiveChallenge | null>(null);
  const [feedback, setFeedback] = useState<ChallengeFeedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** Back-off after a resync error so a skewed clock can't cause a request loop. */
  const [cooldown, setCooldown] = useState(false);
  const [out, setOut] = useState(state.me.finished || state.me.lives <= 0);
  // Keyed by the deadline they refer to, so a shifted deadline (pause/resume) resets them.
  const [startedFor, setStartedFor] = useState<number | null>(() => (now() >= startsAt ? startsAt : null));
  const [roundOverFor, setRoundOverFor] = useState<number | null>(() => (endsAt > 0 && now() >= endsAt ? endsAt : null));
  const started = startedFor === startsAt;
  const roundOver = roundOverFor === endsAt && endsAt > 0;
  const [hud, setHud] = useState<HudStats>({
    score: state.me.score,
    lives: state.me.lives,
    maxLives,
    streak: state.me.streak,
    level: state.me.level,
  });

  const inflight = useRef(false);
  const timers = useRef<number[]>([]);
  const usedOpenChallenge = useRef<string | null>(null);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  // Keep the HUD in sync with authoritative snapshots (adjusting state during render,
  // per React guidance, instead of an effect).
  const { score, lives, streak, level, finished } = state.me;
  const meKey = `${score}|${lives}|${streak}|${level}|${finished}|${maxLives}`;
  const [syncedMeKey, setSyncedMeKey] = useState(meKey);
  if (syncedMeKey !== meKey) {
    setSyncedMeKey(meKey);
    setHud((h) => ({ ...h, score, lives, streak, level, maxLives }));
    if (finished || lives <= 0) setOut(true);
  }

  // Paused: drop the local copy; on resume the server returns it with shifted deadlines.
  const [wasPaused, setWasPaused] = useState(paused);
  if (wasPaused !== paused) {
    setWasPaused(paused);
    if (paused) {
      setChallenge(null);
      setFeedback(null);
    }
  }

  // Lead-in and round-end transitions on the server clock.
  const hasRound = round !== null;
  useEffect(() => {
    if (started || !hasRound) return;
    const id = window.setTimeout(() => setStartedFor(startsAt), Math.max(0, startsAt - now()));
    return () => window.clearTimeout(id);
  }, [started, hasRound, startsAt, now]);

  useEffect(() => {
    if (!hasRound || paused || roundOver) return;
    const id = window.setTimeout(() => {
      setRoundOverFor(endsAt);
      setChallenge(null);
      void refresh();
    }, Math.max(0, endsAt - now()));
    return () => window.clearTimeout(id);
  }, [hasRound, paused, roundOver, endsAt, now, refresh]);

  const handleError = useCallback(
    (error: unknown, retry: () => void) => {
      const e = error instanceof ApiError ? error : new ApiError("internal_error", "Something went wrong.", 500);
      if (RESYNC_CODES.has(e.code)) {
        setChallenge(null);
        // Clear any pending feedback too, otherwise the request loop below would stay parked.
        setFeedback(null);
        setCooldown(true);
        void refresh().finally(() => later(() => setCooldown(false), 1200));
        return;
      }
      if (NEXT_CODES.has(e.code)) {
        later(retry, 250);
        return;
      }
      setNotice(e.message);
      later(() => {
        setNotice(null);
        retry();
      }, RETRY_MS);
    },
    [refresh, later],
  );

  // Lets retry callbacks call the latest requestNext without a self-reference.
  const requestNextRef = useRef<() => void>(() => undefined);

  const requestNext = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    setBusy(true);
    try {
      const result = await playerApi.colorChallenge(sessionId, token);
      if (result.status === "finished") {
        setChallenge(null);
        setOut(true);
        void refresh();
      } else {
        setFeedback(null);
        setChallenge(toActive(result.challenge));
      }
    } catch (error) {
      inflight.current = false;
      setBusy(false);
      handleError(error, () => requestNextRef.current());
      return;
    }
    inflight.current = false;
    setBusy(false);
  }, [sessionId, token, refresh, handleError]);

  useEffect(() => {
    requestNextRef.current = () => void requestNext();
  }, [requestNext]);

  const submit = useCallback(
    async (selection: ChallengeSelection) => {
      if (!challenge || inflight.current) return;
      inflight.current = true;
      setBusy(true);
      try {
        const result = await playerApi.colorSubmit(sessionId, token, challenge.id, selection);
        setHud({ score: result.score, lives: result.lives, maxLives, streak: result.streak, level: result.level, lastGain: result.points });
        setFeedback({
          kind: result.correct ? "correct" : result.expired ? "expired" : "wrong",
          points: result.points,
          pickedIndex: "index" in selection ? selection.index : undefined,
          validIndices: result.expected.valid,
          sequence: result.expected.sequence,
        });
        playSound(result.correct ? "correct" : "wrong");
        inflight.current = false;
        setBusy(false);
        later(() => {
          if (result.finished) {
            setChallenge(null);
            setOut(true);
            void refresh();
          } else {
            void requestNext();
          }
        }, result.correct ? FEEDBACK_MS : FEEDBACK_MS + 500);
      } catch (error) {
        inflight.current = false;
        setBusy(false);
        handleError(error, () => void requestNext());
      }
    },
    [challenge, sessionId, token, maxLives, later, refresh, requestNext, handleError],
  );

  const expire = useCallback(() => {
    if (!challenge) return;
    setFeedback({ kind: "expired", points: 0 });
    // Optimistic: the server records the miss when we ask for the next challenge.
    setHud((h) => ({ ...h, lives: Math.max(0, h.lives - 1), streak: 0, lastGain: 0 }));
    later(() => void requestNext(), FEEDBACK_MS);
  }, [challenge, later, requestNext]);

  // Drive the loop: resume an open challenge after reconnecting, otherwise ask for one.
  const openChallenge = state.color?.open_challenge ?? null;
  const canPlay = started && !paused && !out && !roundOver && !cooldown && state.session.status === "active";
  useEffect(() => {
    if (!canPlay || challenge || feedback || inflight.current) return;
    if (openChallenge && usedOpenChallenge.current !== openChallenge.id && Date.parse(openChallenge.expires_at) > now()) {
      usedOpenChallenge.current = openChallenge.id;
      setChallenge(toActive(openChallenge));
      return;
    }
    void requestNext();
  }, [canPlay, challenge, feedback, openChallenge, now, requestNext]);

  return { challenge, feedback, busy, notice, out, started, roundOver, paused, hud, startsAt, endsAt, submit, expire };
}
