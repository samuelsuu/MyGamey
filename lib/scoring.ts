/**
 * Scoring formulas.
 *
 * The database (public.quiz_points / public.color_points) is authoritative for live games.
 * These TypeScript mirrors power single-player practice, UI previews in the quiz editor and
 * tests; tests/db/*.test.ts asserts SQL ⇄ TS parity on shared vectors.
 */

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export interface QuizScoringConfig {
  /** Fraction (0–1) of a question's points that depends on answer speed. 0 = flat points. */
  speed_bonus_ratio: number;
  /** Extra points per consecutive correct answer before this one (streak capped at 5). */
  streak_bonus: number;
}

export const DEFAULT_QUIZ_SCORING: QuizScoringConfig = { speed_bonus_ratio: 0.5, streak_bonus: 0 };

export interface QuizPointsInput {
  base: number;
  elapsedMs: number;
  limitMs: number;
  speedBonusRatio: number;
  streak: number;
  streakBonus: number;
}

/**
 * Correct answer points: base × (1 − ratio × elapsed/limit) + min(streak, 5) × streakBonus.
 * With the defaults an instant answer earns 1000 and a last-moment answer earns 500.
 * Wrong or missing answers always earn 0 (handled by the caller).
 */
export function quizPoints(input: QuizPointsInput): number {
  const ratio = clamp(input.speedBonusRatio, 0, 1);
  const fraction = input.limitMs > 0 ? clamp(input.elapsedMs / input.limitMs, 0, 1) : 0;
  const streakPart = Math.min(Math.max(input.streak, 0), 5) * Math.max(input.streakBonus, 0);
  return Math.max(0, Math.round(input.base * (1 - ratio * fraction) + streakPart));
}

export type ColorMode = "reaction" | "memory" | "reverse";

export interface ColorPointsInput {
  mode: ColorMode;
  level: number;
  sequenceLength: number;
  elapsedMs: number;
  windowMs: number;
  /** Consecutive correct answers before this one. */
  streak: number;
}

/**
 * Colour challenge points: base × speedFactor × comboMultiplier
 *   base   = memory: 40 × sequence length · reaction/reverse: 100 + 10 × (level − 1)
 *   speed  = 0.5 … 1.0 depending on how much of the window was left
 *   combo  = 1 + 0.1 × min(streak, 10)  (up to ×2)
 */
export function colorPoints(input: ColorPointsInput): number {
  const base = input.mode === "memory" ? 40 * Math.max(input.sequenceLength, 1) : 100 + 10 * (Math.max(input.level, 1) - 1);
  const fraction = input.windowMs > 0 ? clamp(input.elapsedMs / input.windowMs, 0, 1) : 0;
  const speed = 0.5 + 0.5 * (1 - fraction);
  const combo = 1 + Math.min(Math.max(input.streak, 0), 10) * 0.1;
  return Math.round(base * speed * combo);
}

/** Level progression shared by server and practice mode. */
export function nextColorLevel(mode: ColorMode, level: number, correctCountAfter: number): number {
  return mode === "memory" ? level + 1 : 1 + Math.floor(correctCountAfter / 5);
}
