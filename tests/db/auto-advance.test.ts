/**
 * Quiz auto-advance: timer → reveal → leaderboard → next question → … → results, driven by
 * the server (any state read), freezing while paused, and still controllable by the host.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, createUser, rpc, shiftRound, tokenHash, type Db } from "./harness";

let db: Db;
let hostId: string;
let quizId: string;

const TF = (prompt: string) => ({
  question_type: "true_false",
  prompt,
  time_limit_seconds: 10,
  points: 1000,
  options: [
    { label: "True", is_correct: true },
    { label: "False", is_correct: false },
  ],
});

interface Snap {
  session: { status: string; phase: string; auto_next_at: string | null };
  round: { number: number } | null;
}

beforeAll(async () => {
  db = await createTestDb();
  hostId = await createUser(db, "host@harvest.test", "host");
  quizId = await rpc<string>(db, "authenticated", hostId, `select public.save_quiz($1::jsonb) as r`, [
    JSON.stringify({ title: "Auto", questions: [TF("One?"), TF("Two?")] }),
  ]);
});

async function setup(settings: Record<string, unknown> = {}) {
  const sid = await rpc<string>(db, "authenticated", hostId, `select public.create_game_session('quiz', $1, null, null, $2::jsonb) as r`, [
    quizId,
    JSON.stringify({ lead_in_seconds: 0, ...settings }),
  ]);
  const pin = (await db.query<{ pin: string }>(`select pin from public.game_sessions where id = $1`, [sid])).rows[0].pin;
  const p = await rpc<{ participant_id: string }>(db, "service_role", null, `select public.join_session($1, 'Ada', $2, null) as r`, [
    pin,
    tokenHash(`auto-${sid}`),
  ]);
  await rpc(db, "authenticated", hostId, `select public.host_start_game($1) as r`, [sid]);
  return { sid, pid: p.participant_id };
}

const state = (pid: string) => rpc<Snap>(db, "service_role", null, `select public.participant_state($1) as r`, [pid]);
/** Simulates `seconds` passing on the current reveal/leaderboard screen. */
const age = (sid: string, seconds: number) =>
  db.query(`update public.game_sessions set phase_changed_at = phase_changed_at - make_interval(secs => $2) where id = $1`, [sid, seconds]);

describe("quiz auto-advance", () => {
  it("is on by default with sensible timings", async () => {
    const { sid } = await setup();
    const s = await db.query<{ settings: Record<string, unknown> }>(`select settings from public.game_sessions where id = $1`, [sid]);
    expect(s.rows[0].settings).toMatchObject({ auto_advance: true, reveal_seconds: 5, leaderboard_seconds: 6 });
  });

  it("runs the whole game on timers: question → reveal → leaderboard → next → results", async () => {
    const { sid, pid } = await setup({ reveal_seconds: 4, leaderboard_seconds: 4 });
    expect((await state(pid)).session.phase).toBe("question");
    expect((await state(pid)).session.auto_next_at).toBeNull();

    await shiftRound(db, sid, -30); // question timer runs out
    let s = await state(pid);
    expect(s.session.phase).toBe("reveal");
    expect(s.session.auto_next_at).not.toBeNull();

    expect((await state(pid)).session.phase).toBe("reveal"); // not yet
    await age(sid, 5);
    s = await state(pid);
    expect(s.session.phase).toBe("leaderboard");

    await age(sid, 5);
    s = await state(pid);
    expect(s.session.phase).toBe("question");
    expect(s.round?.number).toBe(2);

    await shiftRound(db, sid, -30);
    expect((await state(pid)).session.phase).toBe("reveal");
    await age(sid, 5);
    expect((await state(pid)).session.phase).toBe("leaderboard");
    await age(sid, 5);
    s = await state(pid);
    expect(s.session).toMatchObject({ status: "completed", phase: "finished" });
    const results = await db.query(`select * from public.game_results where session_id = $1`, [sid]);
    expect(results.rows).toHaveLength(1);
  });

  it("freezes the countdown while paused and gives the time back on resume", async () => {
    const { sid, pid } = await setup({ reveal_seconds: 5 });
    await shiftRound(db, sid, -30);
    expect((await state(pid)).session.phase).toBe("reveal");
    await rpc(db, "authenticated", hostId, `select public.host_pause($1) as r`, [sid]);
    await age(sid, 60); // a long pause…
    await db.query(`update public.game_sessions set paused_at = paused_at - interval '60 seconds' where id = $1`, [sid]);
    expect((await state(pid)).session.phase).toBe("reveal");
    expect((await state(pid)).session.auto_next_at).toBeNull();
    await rpc(db, "authenticated", hostId, `select public.host_resume($1) as r`, [sid]);
    // Paused time was handed back, so the reveal screen is still showing.
    const s = await state(pid);
    expect(s.session.phase).toBe("reveal");
    expect(Date.parse(s.session.auto_next_at!)).toBeGreaterThan(Date.now() + 2000);
  });

  it("lets the host skip ahead early", async () => {
    const { sid, pid } = await setup({ reveal_seconds: 30 });
    await shiftRound(db, sid, -30);
    expect((await state(pid)).session.phase).toBe("reveal");
    await rpc(db, "authenticated", hostId, `select public.host_next_question($1) as r`, [sid]);
    const s = await state(pid);
    expect(s.session.phase).toBe("question");
    expect(s.round?.number).toBe(2);
  });

  it("stays on manual control when auto-advance is off", async () => {
    const { sid, pid } = await setup({ auto_advance: false });
    await shiftRound(db, sid, -30);
    expect((await state(pid)).session.phase).toBe("reveal");
    await age(sid, 600);
    const s = await state(pid);
    expect(s.session.phase).toBe("reveal");
    expect(s.session.auto_next_at).toBeNull();
  });

  it("keeps play-again sessions on the same settings", async () => {
    const { sid } = await setup({ auto_advance: false, reveal_seconds: 9 });
    await rpc(db, "authenticated", hostId, `select public.host_end_game($1) as r`, [sid]);
    const next = await rpc<string>(db, "authenticated", hostId, `select public.host_restart_session($1) as r`, [sid]);
    const s = await db.query<{ settings: Record<string, unknown> }>(`select settings from public.game_sessions where id = $1`, [next]);
    expect(s.rows[0].settings).toMatchObject({ auto_advance: false, reveal_seconds: 9 });
  });
});
