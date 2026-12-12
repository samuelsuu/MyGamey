"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { playSound } from "@/lib/sound";
import { colorPoints, nextColorLevel, type ColorMode } from "@/lib/scoring";
import { saveBestScore, useBestScore } from "./best-scores";
import { generateChallenge, isCorrectSelection, type ChallengeExpected, type ChallengeSelection } from "./engine";
import type { ActiveChallenge, ChallengeFeedback, HudStats } from "./types";

export const PRACTICE_LIVES = 3;
const LEAD_IN_MS = 3000;
const FEEDBACK_MS = 750;

export type PracticeStatus = "ready" | "countdown" | "playing" | "over";

interface Run {
  score: number;
  lives: number;
  streak: number;
  bestStreak: number;
  level: number;
  correct: number;
  answered: number;
  lastGain?: number;
}

const freshRun = (): Run => ({ score: 0, lives: PRACTICE_LIVES, streak: 0, bestStreak: 0, level: 1, correct: 0, answered: 0 });

const now = () => Date.now();

/**
 * Single-player Pick the Color. All rules (difficulty curve, scoring, lives) come from the
 * same engine + scoring modules the server uses, so practice feels exactly like the real thing.
 */
export function usePracticeGame(mode: ColorMode) {
  const [status, setStatus] = useState<PracticeStatus>("ready");
  const [run, setRun] = useState<Run>(freshRun);
  const [challenge, setChallenge] = useState<ActiveChallenge | null>(null);
  const [feedback, setFeedback] = useState<ChallengeFeedback | null>(null);
  const [startsAt, setStartsAt] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const best = useBestScore(mode);

  const expected = useRef<ChallengeExpected | null>(null);
  const runRef = useRef(run);
  const timers = useRef<number[]>([]);
  const seq = useRef(0);

  useEffect(() => {
    runRef.current = run;
  }, [run]);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const deal = useCallback(
    (level: number) => {
      const generated = generateChallenge(mode, level);
      const issuedAt = now();
      expected.current = generated.expected;
      seq.current += 1;
      setFeedback(null);
      setChallenge({
        id: `practice-${seq.current}`,
        mode,
        level,
        payload: generated.payload,
        issuedAt,
        displayMs: generated.displayMs,
        inputOpensAt: issuedAt + generated.displayMs,
        inputEndsAt: issuedAt + generated.displayMs + generated.timeLimitMs,
      });
    },
    [mode],
  );

  const finish = useCallback(
    (final: Run) => {
      setStatus("over");
      setChallenge(null);
      const newBest = saveBestScore(mode, final.score);
      setIsNewBest(newBest);
      playSound(newBest ? "winner" : "timeup");
    },
    [mode],
  );

  const resolve = useCallback(
    (current: ActiveChallenge, correct: boolean, kind: ChallengeFeedback["kind"], selection?: ChallengeSelection) => {
      const prev = runRef.current;
      let points = 0;
      if (correct) {
        const elapsed = Math.max(0, now() - current.inputOpensAt);
        const sequenceLength = current.payload.kind === "memory" ? current.payload.sequence.length : 0;
        points = colorPoints({
          mode,
          level: current.level,
          sequenceLength,
          elapsedMs: elapsed,
          windowMs: current.inputEndsAt - current.inputOpensAt,
          streak: prev.streak,
        });
      }
      const next: Run = correct
        ? {
            ...prev,
            score: prev.score + points,
            streak: prev.streak + 1,
            bestStreak: Math.max(prev.bestStreak, prev.streak + 1),
            correct: prev.correct + 1,
            answered: prev.answered + 1,
            level: nextColorLevel(mode, current.level, prev.correct + 1),
            lastGain: points,
          }
        : { ...prev, lives: prev.lives - 1, streak: 0, answered: prev.answered + 1, lastGain: 0 };
      runRef.current = next;
      setRun(next);

      const exp = expected.current;
      setFeedback({
        kind,
        points,
        pickedIndex: selection && "index" in selection ? selection.index : undefined,
        validIndices: exp && "valid" in exp ? exp.valid : undefined,
        sequence: exp && "sequence" in exp ? exp.sequence : undefined,
      });
      playSound(correct ? "correct" : "wrong");

      later(() => {
        if (next.lives <= 0) finish(next);
        else deal(next.level);
      }, correct ? FEEDBACK_MS : FEEDBACK_MS + 500);
    },
    [mode, deal, finish, later],
  );

  const answer = useCallback(
    (selection: ChallengeSelection) => {
      if (!challenge || feedback || status !== "playing" || !expected.current) return;
      if (now() > challenge.inputEndsAt) {
        resolve(challenge, false, "expired", selection);
        return;
      }
      const correct = isCorrectSelection(mode, expected.current, selection);
      resolve(challenge, correct, correct ? "correct" : "wrong", selection);
    },
    [challenge, feedback, status, mode, resolve],
  );

  const expire = useCallback(() => {
    if (!challenge || feedback || status !== "playing") return;
    resolve(challenge, false, "expired");
  }, [challenge, feedback, status, resolve]);

  const start = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    const initial = freshRun();
    runRef.current = initial;
    setRun(initial);
    setFeedback(null);
    setChallenge(null);
    setIsNewBest(false);
    setStartsAt(now() + LEAD_IN_MS);
    setStatus("countdown");
    later(() => {
      setStatus("playing");
      deal(1);
    }, LEAD_IN_MS);
  }, [deal, later]);

  const hud: HudStats = {
    score: run.score,
    lives: run.lives,
    maxLives: PRACTICE_LIVES,
    streak: run.streak,
    level: run.level,
    lastGain: run.lastGain,
  };

  return { status, challenge, feedback, hud, run, best, isNewBest, startsAt, now, start, answer, expire };
}
