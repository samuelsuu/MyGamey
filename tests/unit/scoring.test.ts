import { describe, expect, it } from "vitest";
import { colorPoints, DEFAULT_QUIZ_SCORING, nextColorLevel, quizPoints } from "@/lib/scoring";

const base = { base: 1000, limitMs: 20_000, speedBonusRatio: DEFAULT_QUIZ_SCORING.speed_bonus_ratio, streak: 0, streakBonus: 0 };

describe("quizPoints", () => {
  it("awards the full 1,000 for an instant correct answer", () => {
    expect(quizPoints({ ...base, elapsedMs: 0 })).toBe(1000);
  });

  it("decays linearly to 50% at the buzzer with the default ratio", () => {
    expect(quizPoints({ ...base, elapsedMs: 10_000 })).toBe(750);
    expect(quizPoints({ ...base, elapsedMs: 20_000 })).toBe(500);
  });

  it("rewards faster answers strictly more", () => {
    const scores = [0, 2_000, 5_000, 9_000, 15_000, 19_999].map((elapsedMs) => quizPoints({ ...base, elapsedMs }));
    for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeLessThan(scores[i - 1]);
  });

  it("clamps elapsed time outside the window (late or clock skew)", () => {
    expect(quizPoints({ ...base, elapsedMs: 99_999 })).toBe(500);
    expect(quizPoints({ ...base, elapsedMs: -500 })).toBe(1000);
  });

  it("is configurable: ratio 0 gives flat points, ratio 1 decays to zero", () => {
    expect(quizPoints({ ...base, speedBonusRatio: 0, elapsedMs: 19_000 })).toBe(1000);
    expect(quizPoints({ ...base, speedBonusRatio: 1, elapsedMs: 20_000 })).toBe(0);
  });

  it("adds a capped streak bonus", () => {
    expect(quizPoints({ ...base, elapsedMs: 0, streak: 3, streakBonus: 50 })).toBe(1150);
    expect(quizPoints({ ...base, elapsedMs: 0, streak: 12, streakBonus: 50 })).toBe(1250);
  });

  it("handles zero-point questions and zero-length windows safely", () => {
    expect(quizPoints({ ...base, base: 0, elapsedMs: 1000 })).toBe(0);
    expect(quizPoints({ ...base, limitMs: 0, elapsedMs: 1000 })).toBe(1000);
  });
});

describe("colorPoints", () => {
  it("scales reaction/reverse base points with level", () => {
    const l1 = colorPoints({ mode: "reaction", level: 1, sequenceLength: 0, elapsedMs: 0, windowMs: 3000, streak: 0 });
    const l5 = colorPoints({ mode: "reverse", level: 5, sequenceLength: 0, elapsedMs: 0, windowMs: 3000, streak: 0 });
    expect(l1).toBe(100);
    expect(l5).toBe(140);
  });

  it("scales memory points with sequence length", () => {
    expect(colorPoints({ mode: "memory", level: 4, sequenceLength: 6, elapsedMs: 0, windowMs: 8000, streak: 0 })).toBe(240);
  });

  it("halves points for a last-moment answer and doubles with a 10+ combo", () => {
    expect(colorPoints({ mode: "reaction", level: 1, sequenceLength: 0, elapsedMs: 3000, windowMs: 3000, streak: 0 })).toBe(50);
    expect(colorPoints({ mode: "reaction", level: 1, sequenceLength: 0, elapsedMs: 0, windowMs: 3000, streak: 10 })).toBe(200);
    expect(colorPoints({ mode: "reaction", level: 1, sequenceLength: 0, elapsedMs: 0, windowMs: 3000, streak: 50 })).toBe(200);
  });
});

describe("nextColorLevel", () => {
  it("memory levels up on every success; tap modes every 5 correct", () => {
    expect(nextColorLevel("memory", 3, 10)).toBe(4);
    expect(nextColorLevel("reaction", 1, 4)).toBe(1);
    expect(nextColorLevel("reaction", 1, 5)).toBe(2);
    expect(nextColorLevel("reverse", 2, 14)).toBe(3);
  });
});
