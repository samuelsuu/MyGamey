import { describe, expect, it } from "vitest";
import {
  checkMemoryProgress,
  COLOR_KEYS,
  generateChallenge,
  isCorrectSelection,
  memorySequenceLength,
  MEMORY_PADS,
  reactionTimeLimit,
  reverseTimeLimit,
  tileCountForLevel,
  type MemoryPayload,
  type ReactionPayload,
  type ReversePayload,
} from "@/features/color-game/engine";
import { playbackFrame, MEMORY_INTRO_MS } from "@/features/color-game/use-memory-playback";
import { colorPoints, nextColorLevel } from "@/lib/scoring";
import { seededRandom } from "@/utils/random";

const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7919 + 1);
const LEVELS = [1, 2, 3, 4, 5, 6, 8, 12, 20];

describe("reaction challenges", () => {
  it("always contain exactly one target tile, referenced by expected.valid", () => {
    for (const level of LEVELS) {
      for (const seed of SEEDS) {
        const c = generateChallenge("reaction", level, seededRandom(seed));
        const p = c.payload as ReactionPayload;
        expect(p.kind).toBe("reaction");
        expect(p.tiles).toHaveLength(tileCountForLevel(level));
        const targets = p.tiles.flatMap((t, i) => (t === p.instruction.color ? [i] : []));
        expect(targets).toHaveLength(1);
        expect(c.expected).toEqual({ valid: targets });
        expect(c.timeLimitMs).toBe(reactionTimeLimit(level));
        expect(c.displayMs).toBe(0);
        if (p.instruction.ink) expect(p.instruction.ink).not.toBe(p.instruction.color);
        if (level < 3) expect(p.instruction.ink).toBeNull();
      }
    }
  });

  it("shrinks the time limit with level but never below 900 ms", () => {
    expect(reactionTimeLimit(1)).toBe(3000);
    expect(reactionTimeLimit(5)).toBeLessThan(reactionTimeLimit(2));
    expect(reactionTimeLimit(100)).toBe(900);
  });

  it("randomises tile positions", () => {
    const positions = new Set(SEEDS.map((s) => (generateChallenge("reaction", 1, seededRandom(s)).expected as { valid: number[] }).valid[0]));
    expect(positions.size).toBe(4);
  });
});

describe("reverse challenges", () => {
  it("always contain at least one banned and one safe tile; valid excludes banned", () => {
    for (const level of LEVELS) {
      for (const seed of SEEDS) {
        const c = generateChallenge("reverse", level, seededRandom(seed));
        const p = c.payload as ReversePayload;
        const banned = p.instruction.colors;
        expect(banned).toHaveLength(level >= 4 ? 2 : 1);
        const valid = (c.expected as { valid: number[] }).valid;
        expect(valid.length).toBeGreaterThanOrEqual(1);
        expect(p.tiles.some((t) => banned.includes(t))).toBe(true);
        for (const i of valid) expect(banned).not.toContain(p.tiles[i]);
        const expectedValid = p.tiles.flatMap((t, i) => (banned.includes(t) ? [] : [i]));
        expect(valid).toEqual(expectedValid);
        expect(c.timeLimitMs).toBe(reverseTimeLimit(level));
        if (p.instruction.ink) expect(banned).not.toContain(p.instruction.ink);
      }
    }
  });
});

describe("memory challenges", () => {
  it("grow by one per level, use the right pads and never flash a colour three times in a row", () => {
    for (const level of LEVELS) {
      for (const seed of SEEDS) {
        const c = generateChallenge("memory", level, seededRandom(seed));
        const p = c.payload as MemoryPayload;
        expect(p.sequence).toHaveLength(memorySequenceLength(level));
        expect(p.sequence).toHaveLength(2 + level);
        expect(p.pads).toEqual(MEMORY_PADS.slice(0, level <= 4 ? 4 : 6));
        for (const color of p.sequence) expect(p.pads).toContain(color);
        for (let i = 2; i < p.sequence.length; i++) {
          expect(p.sequence[i] === p.sequence[i - 1] && p.sequence[i] === p.sequence[i - 2]).toBe(false);
        }
        expect(c.expected).toEqual({ sequence: p.sequence });
        expect(c.displayMs).toBe(600 + p.sequence.length * p.step_ms);
        expect(c.timeLimitMs).toBe(2500 + p.sequence.length * 900);
        expect(p.step_ms).toBeGreaterThanOrEqual(380);
      }
    }
  });

  it("playback frames line up with the engine's display window", () => {
    const c = generateChallenge("memory", 3, seededRandom(42));
    const p = c.payload as MemoryPayload;
    expect(playbackFrame(p.sequence, p.step_ms, 0)).toMatchObject({ litColor: null, done: false });
    expect(playbackFrame(p.sequence, p.step_ms, MEMORY_INTRO_MS + 1)).toMatchObject({ stepIndex: 0, litColor: p.sequence[0] });
    expect(playbackFrame(p.sequence, p.step_ms, MEMORY_INTRO_MS + p.step_ms + 1)).toMatchObject({ stepIndex: 1 });
    expect(playbackFrame(p.sequence, p.step_ms, c.displayMs).done).toBe(true);
  });
});

describe("selection validation", () => {
  it("validates tile picks", () => {
    expect(isCorrectSelection("reaction", { valid: [2] }, { index: 2 })).toBe(true);
    expect(isCorrectSelection("reaction", { valid: [2] }, { index: 1 })).toBe(false);
    expect(isCorrectSelection("reverse", { valid: [0, 3] }, { index: 3 })).toBe(true);
    expect(isCorrectSelection("reverse", { valid: [0, 3] }, { index: 1.5 })).toBe(false);
    expect(isCorrectSelection("reaction", { valid: [2] }, { sequence: ["red"] })).toBe(false);
  });

  it("validates full memory sequences only", () => {
    expect(isCorrectSelection("memory", { sequence: ["red", "blue", "red"] }, { sequence: ["red", "blue", "red"] })).toBe(true);
    expect(isCorrectSelection("memory", { sequence: ["red", "blue", "red"] }, { sequence: ["red", "blue"] })).toBe(false);
    expect(isCorrectSelection("memory", { sequence: ["red", "blue"] }, { sequence: ["red", "blue", "red"] })).toBe(false);
    expect(isCorrectSelection("memory", { sequence: ["red"] }, { index: 0 })).toBe(false);
  });

  it("tracks memory input incrementally", () => {
    const seq = ["green", "green", "blue"] as const;
    expect(checkMemoryProgress(seq, [])).toBe("continue");
    expect(checkMemoryProgress(seq, ["green"])).toBe("continue");
    expect(checkMemoryProgress(seq, ["green", "blue"])).toBe("wrong");
    expect(checkMemoryProgress(seq, ["green", "green", "blue"])).toBe("complete");
    expect(checkMemoryProgress(seq, ["red"])).toBe("wrong");
  });

  it("every generated correct answer passes validation", () => {
    for (const mode of ["reaction", "reverse", "memory"] as const) {
      for (const seed of SEEDS.slice(0, 50)) {
        const c = generateChallenge(mode, 3, seededRandom(seed));
        const selection = "valid" in c.expected ? { index: c.expected.valid[0] } : { sequence: c.expected.sequence };
        expect(isCorrectSelection(mode, c.expected, selection)).toBe(true);
      }
    }
  });
});

describe("colour scoring", () => {
  it("rewards speed (50%–100%) and combos (up to ×2)", () => {
    const base = { mode: "reaction" as const, level: 1, sequenceLength: 0, windowMs: 3000 };
    expect(colorPoints({ ...base, elapsedMs: 0, streak: 0 })).toBe(100);
    expect(colorPoints({ ...base, elapsedMs: 3000, streak: 0 })).toBe(50);
    expect(colorPoints({ ...base, elapsedMs: 9999, streak: 0 })).toBe(50);
    expect(colorPoints({ ...base, elapsedMs: 0, streak: 10 })).toBe(200);
    expect(colorPoints({ ...base, elapsedMs: 0, streak: 50 })).toBe(200);
    expect(colorPoints({ ...base, level: 5, elapsedMs: 0, streak: 0 })).toBe(140);
  });

  it("scales memory points by sequence length", () => {
    expect(colorPoints({ mode: "memory", level: 1, sequenceLength: 3, elapsedMs: 0, windowMs: 5000, streak: 0 })).toBe(120);
    expect(colorPoints({ mode: "memory", level: 4, sequenceLength: 6, elapsedMs: 0, windowMs: 5000, streak: 0 })).toBe(240);
  });

  it("levels up every 5 correct (reaction/reverse) and every success (memory)", () => {
    expect(nextColorLevel("reaction", 1, 4)).toBe(1);
    expect(nextColorLevel("reaction", 1, 5)).toBe(2);
    expect(nextColorLevel("reverse", 2, 10)).toBe(3);
    expect(nextColorLevel("memory", 3, 99)).toBe(4);
  });

  it("uses a known palette", () => {
    expect(COLOR_KEYS).toHaveLength(8);
  });
});
