/**
 * Pick the Color – challenge engine (pure, isomorphic).
 *
 * Used on the server to generate authoritative multiplayer challenges (the "expected"
 * half is stored in the database and never sent to players before they answer) and in the
 * browser for single-player practice.
 */
import type { ColorMode } from "@/lib/scoring";
import { secureRandom } from "@/utils/random";

export const COLOR_KEYS = ["red", "blue", "green", "yellow", "purple", "orange", "pink", "teal"] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

export const COLORS: Record<ColorKey, { label: string; hex: string; text: string }> = {
  red: { label: "Red", hex: "#EF3B3B", text: "#FFFFFF" },
  blue: { label: "Blue", hex: "#2F6FED", text: "#FFFFFF" },
  green: { label: "Green", hex: "#1FAE5B", text: "#FFFFFF" },
  yellow: { label: "Yellow", hex: "#FFC928", text: "#1B1530" },
  purple: { label: "Purple", hex: "#8B4DE8", text: "#FFFFFF" },
  orange: { label: "Orange", hex: "#FF7A1A", text: "#1B1530" },
  pink: { label: "Pink", hex: "#F25CA8", text: "#FFFFFF" },
  teal: { label: "Teal", hex: "#14B8B0", text: "#1B1530" },
};

export function isColorKey(value: unknown): value is ColorKey {
  return typeof value === "string" && (COLOR_KEYS as readonly string[]).includes(value);
}

export interface ReactionPayload {
  kind: "reaction";
  instruction: { text: "PICK"; color: ColorKey; ink: ColorKey | null };
  tiles: ColorKey[];
}
export interface ReversePayload {
  kind: "reverse";
  instruction: { text: "DO NOT PICK"; colors: ColorKey[]; ink: ColorKey | null };
  tiles: ColorKey[];
}
export interface MemoryPayload {
  kind: "memory";
  pads: ColorKey[];
  sequence: ColorKey[];
  step_ms: number;
}
export type ChallengePayload = ReactionPayload | ReversePayload | MemoryPayload;

export type ChallengeExpected = { valid: number[] } | { sequence: ColorKey[] };

export type ChallengeSelection = { index: number } | { sequence: ColorKey[] };

export interface GeneratedChallenge {
  mode: ColorMode;
  level: number;
  payload: ChallengePayload;
  expected: ChallengeExpected;
  /** Time during which the challenge is being shown (memory sequence playback). */
  displayMs: number;
  /** Time the player has to respond once input opens. */
  timeLimitMs: number;
}

export type Rng = () => number;

function pick<T>(items: readonly T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function tileCountForLevel(level: number): number {
  if (level <= 2) return 4;
  if (level <= 5) return 6;
  return 9;
}

export function reactionTimeLimit(level: number): number {
  return Math.max(900, 3000 - (level - 1) * 180);
}

export function reverseTimeLimit(level: number): number {
  return Math.max(1000, 3200 - (level - 1) * 180);
}

export function memorySequenceLength(level: number): number {
  return 2 + level;
}

/** Ink colour for the instruction text: from level 3 the word may be painted in a decoy colour (Stroop effect). */
function decoyInk(level: number, avoid: ColorKey[], rng: Rng): ColorKey | null {
  if (level < 3) return null;
  const chance = level >= 6 ? 1 : 0.6;
  if (rng() >= chance) return null;
  return pick(COLOR_KEYS.filter((k) => !avoid.includes(k)), rng);
}

function generateReaction(level: number, rng: Rng): GeneratedChallenge {
  const count = tileCountForLevel(level);
  const pool = shuffle(COLOR_KEYS, rng).slice(0, Math.min(count, COLOR_KEYS.length));
  const target = pool[0];
  const distractors = pool.slice(1);
  const tiles: ColorKey[] = [target];
  while (tiles.length < count) tiles.push(pick(distractors, rng));
  const shuffled = shuffle(tiles, rng);
  return {
    mode: "reaction",
    level,
    payload: { kind: "reaction", instruction: { text: "PICK", color: target, ink: decoyInk(level, [target], rng) }, tiles: shuffled },
    expected: { valid: shuffled.flatMap((t, i) => (t === target ? [i] : [])) },
    displayMs: 0,
    timeLimitMs: reactionTimeLimit(level),
  };
}

function generateReverse(level: number, rng: Rng): GeneratedChallenge {
  const count = tileCountForLevel(level);
  const excludedCount = level >= 4 ? 2 : 1;
  const pool = shuffle(COLOR_KEYS, rng).slice(0, count === 4 ? 4 : 6);
  const excluded = pool.slice(0, excludedCount);
  const allowed = pool.slice(excludedCount);
  // Guarantee: every excluded colour appears (the trap) and at least one valid tile exists.
  const tiles: ColorKey[] = [...excluded, pick(allowed, rng)];
  // Higher levels lean harder on traps: more excluded tiles, fewer safe ones.
  const trapBias = Math.min(0.25 + level * 0.05, 0.6);
  while (tiles.length < count) tiles.push(rng() < trapBias ? pick(excluded, rng) : pick(allowed, rng));
  const shuffled = shuffle(tiles, rng);
  return {
    mode: "reverse",
    level,
    payload: {
      kind: "reverse",
      instruction: { text: "DO NOT PICK", colors: excluded, ink: decoyInk(level, excluded, rng) },
      tiles: shuffled,
    },
    expected: { valid: shuffled.flatMap((t, i) => (excluded.includes(t) ? [] : [i])) },
    displayMs: 0,
    timeLimitMs: reverseTimeLimit(level),
  };
}

export const MEMORY_PADS: ColorKey[] = ["red", "blue", "green", "yellow", "purple", "orange"];

function generateMemory(level: number, rng: Rng): GeneratedChallenge {
  const pads = MEMORY_PADS.slice(0, level <= 4 ? 4 : 6);
  const length = memorySequenceLength(level);
  const sequence: ColorKey[] = [];
  while (sequence.length < length) {
    const next = pick(pads, rng);
    const n = sequence.length;
    // Avoid three identical flashes in a row – visually ambiguous.
    if (n >= 2 && sequence[n - 1] === next && sequence[n - 2] === next) continue;
    sequence.push(next);
  }
  const stepMs = Math.max(380, 650 - (level - 1) * 25);
  return {
    mode: "memory",
    level,
    payload: { kind: "memory", pads, sequence, step_ms: stepMs },
    expected: { sequence },
    displayMs: 600 + length * stepMs,
    timeLimitMs: 2500 + length * 900,
  };
}

export function generateChallenge(mode: ColorMode, level: number, rng: Rng = secureRandom): GeneratedChallenge {
  const safeLevel = Math.max(1, Math.floor(level));
  switch (mode) {
    case "reaction":
      return generateReaction(safeLevel, rng);
    case "reverse":
      return generateReverse(safeLevel, rng);
    case "memory":
      return generateMemory(safeLevel, rng);
  }
}

/** Mirror of the SQL correctness check in public.submit_color_answer. */
export function isCorrectSelection(mode: ColorMode, expected: ChallengeExpected, selection: ChallengeSelection): boolean {
  if (mode === "memory") {
    if (!("sequence" in expected) || !("sequence" in selection) || !Array.isArray(selection.sequence)) return false;
    return (
      selection.sequence.length === expected.sequence.length &&
      selection.sequence.every((key, i) => key === expected.sequence[i])
    );
  }
  if (!("valid" in expected) || !("index" in selection) || !Number.isInteger(selection.index)) return false;
  return expected.valid.includes(selection.index);
}

/**
 * Incremental validation for memory input: returns "continue" while the prefix matches,
 * "complete" once the whole sequence is entered correctly and "wrong" on the first mistake.
 */
export function checkMemoryProgress(sequence: readonly ColorKey[], input: readonly ColorKey[]): "continue" | "complete" | "wrong" {
  for (let i = 0; i < input.length; i++) {
    if (input[i] !== sequence[i]) return "wrong";
  }
  return input.length >= sequence.length ? "complete" : "continue";
}

export const MODE_INFO: Record<ColorMode, { title: string; tagline: string; howTo: string }> = {
  reaction: {
    title: "Color Reaction",
    tagline: "See it. Tap it. Fast.",
    howTo: "Tap the tile that matches the color named. Watch out – the word itself may be painted in a different color!",
  },
  memory: {
    title: "Color Memory",
    tagline: "Watch the pattern, repeat it back.",
    howTo: "The pads flash in a sequence. When they stop, tap them back in the same order. Each round adds one more.",
  },
  reverse: {
    title: "Reverse Color",
    tagline: "Pick anything… except that.",
    howTo: "Tap any tile that is NOT the color named. Later rounds ban two colors at once.",
  },
};
