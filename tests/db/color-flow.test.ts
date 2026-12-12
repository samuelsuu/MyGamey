/**
 * Integration: Pick the Color multiplayer – server-issued challenges, validation, replay and
 * duplicate protection, lives, level progression and automatic finish.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { generateChallenge } from "@/features/color-game/engine";
import { colorPoints, type ColorMode } from "@/lib/scoring";
import { seededRandom } from "@/utils/random";
import { createTestDb, createUser, rpc, shiftRound, tokenHash, type Db } from "./harness";

let db: Db;
let hostId: string;

interface IssueResult {
  status: "issued" | "existing" | "finished";
  challenge?: { id: string; seq: number; level: number; payload: unknown; expires_at: string };
}
interface SubmitResult {
  correct: boolean;
  expired: boolean;
  points: number;
  score: number;
  lives: number;
  streak: number;
  level: number;
  finished: boolean;
  expected: { valid?: number[]; sequence?: string[] };
}

beforeAll(async () => {
  db = await createTestDb();
  hostId = await createUser(db, "colorhost@harvest.test", "host");
});

async function setup(mode: ColorMode, lives = 3, players = ["Ama", "Kofi"]) {
  const sid = await rpc<string>(db, "authenticated", hostId,
    `select public.create_game_session('color', null, null, null, $1::jsonb) as r`,
    [JSON.stringify({ mode, lives, duration_seconds: 60, lead_in_seconds: 0 })]);
  const pin = (await db.query<{ pin: string }>(`select pin from public.game_sessions where id = $1`, [sid])).rows[0].pin;
  const ids: string[] = [];
  for (const name of players) {
    const r = await rpc<{ participant_id: string }>(db, "service_role", null,
      `select public.join_session($1, $2, $3, null) as r`, [pin, name, tokenHash(`${sid}-${name}`)]);
    ids.push(r.participant_id);
  }
  await rpc(db, "authenticated", hostId, `select public.host_start_game($1) as r`, [sid]);
  return { sid, ids };
}

const levelOf = async (pid: string) =>
  (await db.query<{ level: number }>(`select level from public.game_scores where participant_id = $1`, [pid])).rows[0].level;

async function issue(pid: string, mode: ColorMode, seed = 1) {
  const level = await levelOf(pid);
  const ch = generateChallenge(mode, level, seededRandom(seed));
  return rpc<IssueResult>(db, "service_role", null,
    `select public.issue_color_challenge($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7) as r`,
    [pid, mode, level, JSON.stringify(ch.payload), JSON.stringify(ch.expected), ch.displayMs, ch.timeLimitMs]);
}

const submit = (pid: string, challengeId: string, selection: unknown) =>
  rpc<SubmitResult>(db, "service_role", null, `select public.submit_color_answer($1, $2, $3::jsonb) as r`,
    [pid, challengeId, JSON.stringify(selection)]);

const expectedOf = async (challengeId: string) =>
  (await db.query<{ expected: { valid?: number[]; sequence?: string[] } }>(
    `select expected from public.color_challenges where id = $1`, [challengeId])).rows[0].expected;

describe("color reaction (multiplayer)", () => {
  it("issues challenges server-side and keeps the answer private", async () => {
    const { ids } = await setup("reaction");
    const r = await issue(ids[0], "reaction");
    expect(r.status).toBe("issued");
    expect(JSON.stringify(r.challenge)).not.toContain("valid");
    // Asking again while one is live returns the same challenge (no re-rolling for an easier board).
    const again = await issue(ids[0], "reaction", 99);
    expect(again.status).toBe("existing");
    expect(again.challenge?.id).toBe(r.challenge?.id);
  });

  it("scores correct taps, rejects replays, and takes a life for wrong taps", async () => {
    const { ids } = await setup("reaction");
    const pid = ids[0];
    const first = await issue(pid, "reaction");
    const exp = await expectedOf(first.challenge!.id);
    const ok = await submit(pid, first.challenge!.id, { index: exp.valid![0] });
    expect(ok.correct).toBe(true);
    expect(ok.points).toBeGreaterThanOrEqual(50);
    expect(ok.score).toBe(ok.points);
    expect(ok.streak).toBe(1);
    await expect(submit(pid, first.challenge!.id, { index: exp.valid![0] })).rejects.toThrow(/already_answered/);

    const second = await issue(pid, "reaction", 2);
    const exp2 = await expectedOf(second.challenge!.id);
    const wrongIndex = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((i) => !exp2.valid!.includes(i))!;
    const bad = await submit(pid, second.challenge!.id, { index: wrongIndex });
    expect(bad).toMatchObject({ correct: false, points: 0, lives: 2, streak: 0 });
    expect(bad.score).toBe(ok.score);
  });

  it("cannot submit another player's challenge", async () => {
    const { ids } = await setup("reaction");
    const r = await issue(ids[0], "reaction");
    await expect(submit(ids[1], r.challenge!.id, { index: 0 })).rejects.toThrow(/challenge_not_found/);
  });

  it("levels up every 5 correct answers", async () => {
    const { ids } = await setup("reaction");
    const pid = ids[0];
    for (let i = 0; i < 5; i++) {
      const r = await issue(pid, "reaction", 10 + i);
      const exp = await expectedOf(r.challenge!.id);
      await submit(pid, r.challenge!.id, { index: exp.valid![0] });
    }
    expect(await levelOf(pid)).toBe(2);
  });

  it("counts an expired, unanswered challenge as a miss and ends the run at zero lives", async () => {
    const { ids } = await setup("reaction", 1);
    const pid = ids[0];
    const r = await issue(pid, "reaction");
    await db.query(`update public.color_challenges set issued_at = issued_at - interval '10 seconds',
                    expires_at = expires_at - interval '10 seconds' where id = $1`, [r.challenge!.id]);
    const next = await issue(pid, "reaction");
    expect(next.status).toBe("finished");
    const score = await db.query<{ lives: number; finished_at: string | null }>(
      `select lives, finished_at from public.game_scores where participant_id = $1`, [pid]);
    expect(score.rows[0].lives).toBe(0);
    expect(score.rows[0].finished_at).not.toBeNull();
  });

  it("rejects late submissions after the challenge window", async () => {
    const { ids } = await setup("reaction");
    const pid = ids[0];
    const r = await issue(pid, "reaction");
    const exp = await expectedOf(r.challenge!.id);
    await db.query(`update public.color_challenges set issued_at = issued_at - interval '10 seconds',
                    expires_at = expires_at - interval '10 seconds' where id = $1`, [r.challenge!.id]);
    const res = await submit(pid, r.challenge!.id, { index: exp.valid![0] });
    expect(res).toMatchObject({ correct: false, expired: true, points: 0, lives: 2 });
  });

  it("finishes the game automatically when the round clock runs out", async () => {
    const { sid, ids } = await setup("reaction");
    await shiftRound(db, sid, -120);
    await expect(issue(ids[0], "reaction")).rejects.toThrow(/time_up/);
    const st = await rpc<{ session: { status: string; phase: string } }>(db, "service_role", null,
      `select public.participant_state($1) as r`, [ids[0]]);
    expect(st.session).toMatchObject({ status: "completed", phase: "finished" });
    const results = await db.query(`select * from public.game_results where session_id = $1`, [sid]);
    expect(results.rows).toHaveLength(2);
  });
});

describe("color memory (multiplayer)", () => {
  it("validates full sequences and grows the sequence each success", async () => {
    const { ids } = await setup("memory");
    const pid = ids[0];
    const r = await issue(pid, "memory");
    const exp = await expectedOf(r.challenge!.id);
    expect(exp.sequence).toHaveLength(3);
    const wrong = await submit(pid, r.challenge!.id, { sequence: [...exp.sequence!].reverse().concat("red") });
    expect(wrong.correct).toBe(false);
    expect(wrong.level).toBe(1);

    const r2 = await issue(pid, "memory", 5);
    const exp2 = await expectedOf(r2.challenge!.id);
    const right = await submit(pid, r2.challenge!.id, { sequence: exp2.sequence });
    expect(right.correct).toBe(true);
    expect(right.level).toBe(2);
    const r3 = await issue(pid, "memory", 6);
    expect((await expectedOf(r3.challenge!.id)).sequence).toHaveLength(4);
  });

  it("rejects issuing for the wrong mode", async () => {
    const { ids } = await setup("memory");
    await expect(issue(ids[0], "reaction")).rejects.toThrow(/invalid_mode/);
  });
});

describe("reverse color (multiplayer)", () => {
  it("accepts any tile except the banned colour(s)", async () => {
    const { ids } = await setup("reverse");
    const pid = ids[0];
    const r = await issue(pid, "reverse");
    const payload = r.challenge!.payload as { tiles: string[]; instruction: { colors: string[] } };
    const safe = payload.tiles.findIndex((t) => !payload.instruction.colors.includes(t));
    const trap = payload.tiles.findIndex((t) => payload.instruction.colors.includes(t));
    expect(safe).toBeGreaterThanOrEqual(0);
    expect(trap).toBeGreaterThanOrEqual(0);
    const ok = await submit(pid, r.challenge!.id, { index: safe });
    expect(ok.correct).toBe(true);
    const r2 = await issue(pid, "reverse", 7);
    const p2 = r2.challenge!.payload as { tiles: string[]; instruction: { colors: string[] } };
    const trap2 = p2.tiles.findIndex((t) => p2.instruction.colors.includes(t));
    const bad = await submit(pid, r2.challenge!.id, { index: trap2 });
    expect(bad.correct).toBe(false);
  });
});

describe("color scoring parity", () => {
  it("SQL color_points matches the TypeScript implementation", async () => {
    const cases: [ColorMode, number, number, number, number, number][] = [
      ["reaction", 1, 0, 0, 3000, 0],
      ["reaction", 4, 0, 1500, 2460, 3],
      ["reverse", 9, 0, 2999, 1760, 12],
      ["memory", 3, 5, 4000, 7000, 2],
      ["memory", 1, 3, 0, 5200, 0],
    ];
    for (const c of cases) {
      const r = await db.query<{ p: number }>(`select public.color_points($1, $2, $3, $4, $5, $6) as p`, c);
      expect(r.rows[0].p).toBe(colorPoints({ mode: c[0], level: c[1], sequenceLength: c[2], elapsedMs: c[3], windowMs: c[4], streak: c[5] }));
    }
  });
});
