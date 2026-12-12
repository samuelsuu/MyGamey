import { describe, expect, it } from "vitest";
import { gapToNext, ordinal, podium, rankEntries, rankMovement, scoreGain } from "@/lib/leaderboard";

const players = [
  { id: "a", name: "Ama", score: 1200 },
  { id: "b", name: "Ben", score: 2500 },
  { id: "c", name: "Chi", score: 1200 },
  { id: "d", name: "Dee", score: 900 },
  { id: "e", name: "Eli", score: 2500 },
];

describe("rankEntries", () => {
  it("uses standard competition ranking (1,1,3,3,5) like SQL rank()", () => {
    const ranked = rankEntries(players, (x, y) => x.name.localeCompare(y.name));
    expect(ranked.map((r) => [r.id, r.rank])).toEqual([
      ["b", 1],
      ["e", 1],
      ["a", 3],
      ["c", 3],
      ["d", 5],
    ]);
  });

  it("does not mutate its input", () => {
    const copy = [...players];
    rankEntries(players);
    expect(players).toEqual(copy);
  });

  it("handles an empty list", () => {
    expect(rankEntries([])).toEqual([]);
  });
});

describe("movement and gains", () => {
  it("reports climbs as positive and drops as negative", () => {
    expect(rankMovement(2, 5)).toBe(3);
    expect(rankMovement(4, 1)).toBe(-3);
    expect(rankMovement(3, 3)).toBe(0);
    expect(rankMovement(1, null)).toBe(0);
  });

  it("computes non-negative score gains", () => {
    expect(scoreGain(1500, 700)).toBe(800);
    expect(scoreGain(700, 700)).toBe(0);
    expect(scoreGain(700, undefined)).toBe(0);
  });

  it("finds the points needed to pass the next player above", () => {
    const ranked = rankEntries(players);
    expect(gapToNext(ranked, "d")).toBe(300);
    expect(gapToNext(ranked, "a")).toBe(1300);
    expect(gapToNext(ranked, "b")).toBeNull();
  });
});

describe("podium", () => {
  it("groups ties onto the same step", () => {
    const p = podium(rankEntries(players));
    expect(p.first.map((x) => x.id).sort()).toEqual(["b", "e"]);
    expect(p.second).toEqual([]);
    expect(p.third.map((x) => x.id).sort()).toEqual(["a", "c"]);
  });
});

describe("ordinal", () => {
  it.each([
    [1, "1st"],
    [2, "2nd"],
    [3, "3rd"],
    [4, "4th"],
    [11, "11th"],
    [12, "12th"],
    [13, "13th"],
    [21, "21st"],
    [102, "102nd"],
  ])("%i → %s", (n, s) => expect(ordinal(n)).toBe(s));
});
