/**
 * Session timer override + "first correct answer takes the points" scoring.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, createUser, rpc, tokenHash, type Db } from "./harness";

let db: Db;
let hostId: string;
let quizId: string;

const MC = (prompt: string, seconds: number) => ({
  question_type: "multiple_choice",
  prompt,
  time_limit_seconds: seconds,
  points: 1000,
  options: [
    { label: "Right", is_correct: true },
    { label: "Wrong", is_correct: false },
  ],
});

interface Snap {
  session: { phase: string; scoring_mode: string };
  me: { score: number };
  round: { id: string; time_limit_seconds: number; reveal: { my_result: { is_correct: boolean; points: number } | null } | null };
  round_winner: { display_name: string; points: number } | null;
}

beforeAll(async () => {
  db = await createTestDb();
  hostId = await createUser(db, "host@harvest.test", "host");
  quizId = await rpc<string>(db, "authenticated", hostId, `select public.save_quiz($1::jsonb) as r`, [
    JSON.stringify({ title: "Fastest", questions: [MC("Q1?", 30), MC("Q2?", 45)] }),
  ]);
});

async function setup(settings: Record<string, unknown>, names = ["Ama", "Ben", "Chi"]) {
  const sid = await rpc<string>(db, "authenticated", hostId, `select public.create_game_session('quiz', $1, null, null, $2::jsonb) as r`, [
    quizId,
    JSON.stringify({ lead_in_seconds: 0, ...settings }),
  ]);
  const pin = (await db.query<{ pin: string }>(`select pin from public.game_sessions where id = $1`, [sid])).rows[0].pin;
  const ids: Record<string, string> = {};
  for (const n of names) {
    ids[n] = (await rpc<{ participant_id: string }>(db, "service_role", null, `select public.join_session($1, $2, $3, null) as r`, [pin, n, tokenHash(`${sid}-${n}`)])).participant_id;
  }
  await rpc(db, "authenticated", hostId, `select public.host_start_game($1) as r`, [sid]);
  return { sid, ids };
}

const state = (pid: string) => rpc<Snap>(db, "service_role", null, `select public.participant_state($1) as r`, [pid]);
const answer = (pid: string, roundId: string, option: number) =>
  rpc(db, "service_role", null, `select public.submit_quiz_answer($1, $2, $3) as r`, [pid, roundId, option]);
/** Makes an already-submitted answer look like it arrived `ms` after the question opened. */
const setResponse = (pid: string, roundId: string, ms: number) =>
  db.query(
    `update public.participant_answers a set response_ms = $3::int,
            answered_at = (select started_at from public.game_rounds where id = $2) + make_interval(secs => $3::int / 1000.0)
      where participant_id = $1 and round_id = $2`,
    [pid, roundId, ms],
  );

describe("session-wide question timer", () => {
  it("uses the fixed timer for every question when set", async () => {
    const { sid, ids } = await setup({ time_limit_seconds: 6 });
    const s = await state(ids.Ama);
    expect(s.round.time_limit_seconds).toBe(6);
    const window = await db.query<{ secs: number }>(
      `select extract(epoch from ends_at - started_at)::int as secs from public.game_rounds where session_id = $1`, [sid]);
    expect(window.rows[0].secs).toBe(6);
  });

  it("falls back to each question's own timer when not set", async () => {
    const { ids } = await setup({});
    expect((await state(ids.Ama)).round.time_limit_seconds).toBe(30);
  });
});

describe("first correct answer takes the points", () => {
  it("awards the full points only to the earliest correct answer", async () => {
    const { sid, ids } = await setup({ scoring_mode: "first_correct", time_limit_seconds: 6 });
    const roundId = (await state(ids.Ama)).round.id;
    await answer(ids.Ama, roundId, 0); // correct
    await answer(ids.Ben, roundId, 0); // correct
    await answer(ids.Chi, roundId, 1); // wrong (but fastest of all)
    await setResponse(ids.Chi, roundId, 400);
    await setResponse(ids.Ben, roundId, 1200);
    await setResponse(ids.Ama, roundId, 2500);
    await rpc(db, "service_role", null, `select public.sync_session($1) as r`, [sid]);

    const ben = await state(ids.Ben);
    const ama = await state(ids.Ama);
    const chi = await state(ids.Chi);
    expect(ben.session.scoring_mode).toBe("first_correct");
    expect(ben.round_winner).toMatchObject({ display_name: "Ben", points: 1000 });
    expect(ben.me.score).toBe(1000); // full points, no speed reduction
    expect(ama.round.reveal?.my_result).toMatchObject({ is_correct: true, points: 0 });
    expect(ama.me.score).toBe(0);
    expect(chi.me.score).toBe(0);
  });

  it("gives nobody points when nobody is right", async () => {
    const { sid, ids } = await setup({ scoring_mode: "first_correct" }, ["Dee", "Eli"]);
    const roundId = (await state(ids.Dee)).round.id;
    await answer(ids.Dee, roundId, 1);
    await answer(ids.Eli, roundId, 1);
    await rpc(db, "service_role", null, `select public.sync_session($1) as r`, [sid]);
    const s = await state(ids.Dee);
    expect(s.session.phase).toBe("reveal");
    expect(s.round_winner).toBeNull();
    expect(s.me.score).toBe(0);
  });

  it("keeps the normal speed scoring as the default", async () => {
    const { sid, ids } = await setup({}, ["Fay", "Gus"]);
    const roundId = (await state(ids.Fay)).round.id;
    await answer(ids.Fay, roundId, 0);
    await answer(ids.Gus, roundId, 0);
    await rpc(db, "service_role", null, `select public.sync_session($1) as r`, [sid]);
    const fay = await state(ids.Fay);
    const gus = await state(ids.Gus);
    expect(fay.session.scoring_mode).toBe("speed");
    expect(fay.round_winner).toBeNull();
    expect(fay.me.score).toBeGreaterThan(0);
    expect(gus.me.score).toBeGreaterThan(0);
  });
});
