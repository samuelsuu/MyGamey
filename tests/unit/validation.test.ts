import { describe, expect, it } from "vitest";
import { ERROR_CATALOG, isErrorCode, toAppError } from "@/lib/errors";
import { hashToken, isWellFormedToken } from "@/lib/tokens";
import { answerSchema, colorSubmitSchema, createSessionSchema, displayNameSchema, joinSchema, pinSchema, quizQuestionSchema } from "@/lib/validation";

describe("pin & name validation", () => {
  it("accepts 6-digit PINs (spaces tolerated) and rejects others", () => {
    expect(pinSchema.parse(" 482 917 ")).toBe("482917");
    for (const bad of ["12345", "1234567", "012345", "abcdef", ""]) expect(pinSchema.safeParse(bad).success).toBe(false);
  });

  it("normalises display names and enforces length/charset", () => {
    expect(displayNameSchema.parse("  Ama   Mensah ")).toBe("Ama Mensah");
    expect(displayNameSchema.parse("Zoë 🎉")).toBe("Zoë 🎉");
    expect(displayNameSchema.safeParse("").success).toBe(false);
    expect(displayNameSchema.safeParse("x".repeat(25)).success).toBe(false);
    expect(displayNameSchema.safeParse("<script>").success).toBe(false);
  });

  it("validates the join payload", () => {
    expect(joinSchema.safeParse({ pin: "123456", displayName: "Kofi" }).success).toBe(true);
    expect(joinSchema.safeParse({ pin: "123456" }).success).toBe(false);
  });
});

describe("gameplay payloads", () => {
  it("only accepts option indexes 0–3 and real UUIDs", () => {
    const roundId = "4f1d1a8e-6d3a-4b8e-9c55-2a0f0c6f8b11";
    expect(answerSchema.safeParse({ roundId, optionIndex: 2 }).success).toBe(true);
    expect(answerSchema.safeParse({ roundId, optionIndex: 4 }).success).toBe(false);
    expect(answerSchema.safeParse({ roundId: "nope", optionIndex: 1 }).success).toBe(false);
    // Client-sent scores or correctness flags are simply not part of the contract.
    expect(answerSchema.parse({ roundId, optionIndex: 1, points: 99999 } as unknown)).toEqual({ roundId, optionIndex: 1 });
  });

  it("validates colour selections", () => {
    const challengeId = "4f1d1a8e-6d3a-4b8e-9c55-2a0f0c6f8b11";
    expect(colorSubmitSchema.safeParse({ challengeId, selection: { index: 3 } }).success).toBe(true);
    expect(colorSubmitSchema.safeParse({ challengeId, selection: { sequence: ["red", "blue"] } }).success).toBe(true);
    expect(colorSubmitSchema.safeParse({ challengeId, selection: { sequence: ["magenta"] } }).success).toBe(false);
  });

  it("validates session creation per game type", () => {
    expect(createSessionSchema.safeParse({ gameType: "color", settings: { mode: "memory", duration_seconds: 90, lives: 3 } }).success).toBe(true);
    expect(createSessionSchema.safeParse({ gameType: "color", settings: { mode: "memory", duration_seconds: 5, lives: 3 } }).success).toBe(false);
    expect(createSessionSchema.safeParse({ gameType: "quiz" }).success).toBe(false);
  });
});

describe("quiz question validation", () => {
  const q = {
    question_type: "multiple_choice" as const,
    prompt: "Who built the ark?",
    time_limit_seconds: 20,
    points: 1000,
    options: [
      { label: "Noah", is_correct: true },
      { label: "Moses", is_correct: false },
    ],
  };
  it("requires exactly one correct answer", () => {
    expect(quizQuestionSchema.safeParse(q).success).toBe(true);
    expect(quizQuestionSchema.safeParse({ ...q, options: q.options.map((o) => ({ ...o, is_correct: true })) }).success).toBe(false);
    expect(quizQuestionSchema.safeParse({ ...q, options: q.options.map((o) => ({ ...o, is_correct: false })) }).success).toBe(false);
  });
  it("enforces 2–4 options and exactly 2 for true/false", () => {
    expect(quizQuestionSchema.safeParse({ ...q, options: [q.options[0]] }).success).toBe(false);
    expect(quizQuestionSchema.safeParse({ ...q, options: [...q.options, ...q.options, q.options[1]] }).success).toBe(false);
    expect(quizQuestionSchema.safeParse({ ...q, question_type: "true_false", options: [...q.options, { label: "Maybe", is_correct: false }] }).success).toBe(false);
  });
  it("bounds time limits and points", () => {
    expect(quizQuestionSchema.safeParse({ ...q, time_limit_seconds: 3 }).success).toBe(false);
    expect(quizQuestionSchema.safeParse({ ...q, points: 5000 }).success).toBe(false);
  });
});

describe("participant tokens", () => {
  it("hashes deterministically to 64 hex chars and recognises well-formed tokens", () => {
    const token = "A".repeat(43);
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toBe(hashToken("B".repeat(43)));
    expect(isWellFormedToken(token)).toBe(true);
    expect(isWellFormedToken("short")).toBe(false);
    expect(isWellFormedToken(null)).toBe(false);
  });
});

describe("error mapping", () => {
  it("maps database error codes to friendly AppErrors with HTTP statuses", () => {
    expect(toAppError({ message: "time_up" })).toMatchObject({ code: "time_up", status: 409 });
    expect(toAppError({ message: "not_authorized" })).toMatchObject({ code: "not_authorized", status: 403 });
    expect(toAppError({ message: "boom", code: "XX000" })).toMatchObject({ code: "internal_error", status: 500 });
    expect(toAppError({ message: "permission denied", code: "42501" })).toMatchObject({ code: "not_authorized" });
  });

  it("covers every code the database can raise", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const dir = "supabase/migrations";
    const sql = readdirSync(dir).map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n");
    const raised = [...sql.matchAll(/raise exception '([a-z_]+)'/g)].map((m) => m[1]);
    expect(raised.length).toBeGreaterThan(20);
    for (const code of new Set(raised)) expect(isErrorCode(code), `missing catalog entry for ${code}`).toBe(true);
    expect(Object.keys(ERROR_CATALOG).length).toBeGreaterThan(30);
  });
});
