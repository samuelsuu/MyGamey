import type { ColorMode } from "@/lib/scoring";
import type { ChallengePayload, ColorKey } from "./engine";

/**
 * A challenge normalised for rendering, independent of where it came from
 * (server-issued in multiplayer, locally generated in practice). All times are in the
 * caller's `now()` clock domain (server-aligned in multiplayer, device clock in practice).
 */
export interface ActiveChallenge {
  id: string;
  mode: ColorMode;
  level: number;
  payload: ChallengePayload;
  issuedAt: number;
  displayMs: number;
  /** Moment input opens (after memory playback; equals issuedAt otherwise). */
  inputOpensAt: number;
  /** Moment the answer window closes. */
  inputEndsAt: number;
}

export interface ChallengeFeedback {
  kind: "correct" | "wrong" | "expired";
  points: number;
  pickedIndex?: number;
  validIndices?: number[];
  sequence?: ColorKey[];
}

export interface HudStats {
  score: number;
  lives: number;
  maxLives: number;
  streak: number;
  level: number;
  lastGain?: number;
}
