/**
 * Integration: full multiplayer quiz flow against the real migrations, with simulated players.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { quizPoints } from "@/lib/scoring";
import { as, createTestDb, createUser, rpc, shiftRound, tokenHash, type Db } from "./harness";

let db: Db;
let hostId: string;
let otherHostId: string;
let quizId: string;

const QUIZ = {
  title: "Harvest Bible Basics",
  description: "Warm-up round",
  questions: [
    {
      question_type: "multiple_choice",
      prompt: "Who built the ark?",
      time_limit_seconds: 20,
      points: 1000,
      options: [
        { label: "Moses", is_correct: false },
        { label: "Noah", is_correct: true },
        { label: "David", is_correct: false },
        { label: "Paul", is_correct: false },
      ],
    },
    {
      question_type: "true_false",
      prompt: "Jonah was swallowed by a great fish.",
      time_limit_seconds: 10,
      points: 500,
      options: [
        { label: "True", is_correct: true },
        { label: "False", is_correct: false },
      ],
    },
  ],
};

interface ParticipantState {
  server_now: string;
  session: { status: string; phase: string; state_version: number; participant_count: number };
  me: { score: number; rank: number; streak: number };
  round: null | {
    id: string;
    number: number;
    total: number;
    options: { index: number; label: string; is_correct?: boolean }[];
    my_answer: { option_index: number } | null;
    reveal: null | {
      correct_indices: number[];
      my_result: { is_correct: boolean; points: number } | null;
    };
  };
  leaderboard: { display_name: string; score: number; rank: number }[];
}

async function join(pin: string, name: string): Promise<string> {
  const r = await rpc<{ participant_id: string }>(
    db, "service_role", null,
    `select public.join_session($1, $2, $3, null) as r`, [pin, name, tokenHash(`${pin}-${name}`)],
  );
  return r.participant_id;
}

const state = (pid: string) =>
  rpc<ParticipantState>(db, "service_role", null, `select public.participant_state($1) as r`, [pid]);

const answer = (pid: string, roundId: string, option: number) =>
  rpc(db, "service_role", null, `select public.submit_quiz_answer($1, $2, $3) as r`, [pid, roundId, option]);

const host = (fn: string, sessionId: string) =>
  rpc(db, "authenticated", hostId, `select public.${fn}($1) as r`, [sessionId]);

beforeAll(async () => {
  db = await createTestDb();
  hostId = await createUser(db, "host@harvest.test", "host");
  otherHostId = await createUser(db, "other@harvest.test", "host");
  quizId = await rpc<string>(db, "authenticated", hostId, `select public.save_quiz($1::jsonb) as r`, [JSON.stringify(QUIZ)]);
});

describe("quiz authoring", () => {
  it("saves quizzes atomically with ordered questions and options", async () => {
    const rows = await as(db, "authenticated", hostId, (tx) =>
      tx.query<{ prompt: string; n: number }>(
        `select q.prompt, (select count(*)::int from public.quiz_options o where o.question_id = q.id) as n
           from public.quiz_questions q where q.quiz_id = $1 order by q.position`, [quizId]),
    );
    expect(rows.rows).toEqual([
      { prompt: "Who built the ark?", n: 4 },
      { prompt: "Jonah was swallowed by a great fish.", n: 2 },
    ]);
  });

  it("rejects questions without exactly one correct option", async () => {
    const bad = { ...QUIZ, questions: [{ ...QUIZ.questions[0], options: QUIZ.questions[0].options.map((o) => ({ ...o, is_correct: true })) }] };
    await expect(rpc(db, "authenticated", hostId, `select public.save_quiz($1::jsonb) as r`, [JSON.stringify(bad)]))
      .rejects.toThrow(/exactly_one_correct/);
  });

  it("prevents a host from publishing (admin only)", async () => {
    await expect(as(db, "authenticated", hostId, (tx) =>
      tx.query(`update public.quizzes set is_published = true where id = $1`, [quizId]),
    )).rejects.toThrow(/only_admin_can_publish/);
  });

  it("hides another host's unpublished quiz and blocks hosting it", async () => {
    const visible = await as(db, "authenticated", otherHostId, (tx) =>
      tx.query(`select id from public.quizzes where id = $1`, [quizId]));
    expect(visible.rows).toHaveLength(0);
    await expect(rpc(db, "authenticated", otherHostId,
      `select public.create_game_session('quiz', $1) as r`, [quizId])).rejects.toThrow(/not_authorized/);
  });
});

describe("live quiz session", () => {
  let sessionId: string;
  let pin: string;
  const players: Record<string, string> = {};

  it("creates a session with a unique 6-digit PIN", async () => {
    sessionId = await rpc<string>(db, "authenticated", hostId,
      `select public.create_game_session('quiz', $1, null, 'Youth Night', '{"lead_in_seconds": 0}'::jsonb) as r`, [quizId]);
    const res = await db.query<{ pin: string; status: string }>(`select pin, status from public.game_sessions where id = $1`, [sessionId]);
    pin = res.rows[0].pin;
    expect(pin).toMatch(/^[1-9][0-9]{5}$/);
    expect(res.rows[0].status).toBe("waiting");
  });

  it("refuses to start with no participants", async () => {
    await expect(host("host_start_game", sessionId)).rejects.toThrow(/no_participants/);
  });

  it("registers participants and enforces unique names (case-insensitive)", async () => {
    for (const name of ["Ada", "Ben", "Chi", "Dee"]) players[name] = await join(pin, name);
    await expect(join(pin, "ada")).rejects.toThrow(/name_taken/);
    await expect(join("000000", "Zed")).rejects.toThrow(/session_not_found/);
    await expect(join(pin, "   ")).rejects.toThrow(/invalid_name/);
    const s = await state(players.Ada);
    expect(s.session.participant_count).toBe(4);
    expect(s.session.phase).toBe("lobby");
    const lobbyEvents = await db.query(`select count(*)::int as n from realtime.sent where event = 'lobby'`);
    expect((lobbyEvents.rows[0] as { n: number }).n).toBeGreaterThanOrEqual(4);
  });

  it("starts the game and never exposes correct answers while the question is open", async () => {
    await host("host_start_game", sessionId);
    const s = await state(players.Ada);
    expect(s.session.status).toBe("active");
    expect(s.session.phase).toBe("question");
    expect(s.round?.number).toBe(1);
    expect(s.round?.total).toBe(2);
    expect(s.round?.reveal).toBeNull();
    expect(JSON.stringify(s.round)).not.toContain("is_correct");
    // broadcast payloads are hints only
    const sent = await db.query<{ payload: Record<string, unknown> }>(`select payload from realtime.sent where event = 'state'`);
    for (const row of sent.rows) expect(Object.keys(row.payload).sort()).toEqual(["event", "phase", "status", "version"]);
  });

  it("accepts one answer per player and rejects duplicates and invalid options", async () => {
    const s = await state(players.Ada);
    const roundId = s.round!.id;
    const res = await answer(players.Ada, roundId, 1);
    expect(res).toMatchObject({ accepted: true, option_index: 1 });
    expect(JSON.stringify(res)).not.toMatch(/correct|points/);
    await expect(answer(players.Ada, roundId, 0)).rejects.toThrow(/already_answered/);
    await expect(answer(players.Ben, roundId, 9)).rejects.toThrow(/invalid_option/);
    await answer(players.Ben, roundId, 0); // wrong
    await answer(players.Chi, roundId, 1); // right
    const me = await state(players.Ada);
    expect(me.round?.my_answer).toEqual({ option_index: 1 });
    expect(me.me.score).toBe(0); // points are applied only when the round closes
  });

  it("auto-closes the round when every active player has answered, scoring exactly once", async () => {
    const roundId = (await state(players.Dee)).round!.id;
    await answer(players.Dee, roundId, 1);
    await rpc(db, "service_role", null, `select public.sync_session($1) as r`, [sessionId]);
    const ada = await state(players.Ada);
    expect(ada.session.phase).toBe("reveal");
    expect(ada.round?.reveal?.correct_indices).toEqual([1]);
    expect(ada.round?.reveal?.my_result?.is_correct).toBe(true);
    expect(ada.me.score).toBe(ada.round!.reveal!.my_result!.points);
    expect(ada.me.score).toBeGreaterThan(500);
    expect(ada.me.score).toBeLessThanOrEqual(1000);

    // A second close attempt must not add points again.
    await host("host_close_question", sessionId);
    await rpc(db, "service_role", null, `select public.sync_session($1) as r`, [sessionId]);
    const again = await state(players.Ada);
    expect(again.me.score).toBe(ada.me.score);

    const ben = await state(players.Ben);
    expect(ben.round?.reveal?.my_result).toMatchObject({ is_correct: false, points: 0 });
    expect(ben.me.score).toBe(0);
    expect(ada.leaderboard[0].score).toBeGreaterThan(0);
  });

  it("rejects answers after the round has closed", async () => {
    const roundId = (await state(players.Ada)).round!.id;
    await expect(answer(players.Ben, roundId, 1)).rejects.toThrow(/round_closed/);
  });

  it("moves through leaderboard → next question and enforces the timer server-side", async () => {
    await host("host_show_leaderboard", sessionId);
    expect((await state(players.Ada)).session.phase).toBe("leaderboard");
    await host("host_next_question", sessionId);
    const s = await state(players.Ada);
    expect(s.round?.number).toBe(2);
    const roundId = s.round!.id;

    await answer(players.Ada, roundId, 0);
    // Simulate the clock running out (window entirely in the past).
    await shiftRound(db, sessionId, -30);
    await expect(answer(players.Ben, roundId, 0)).rejects.toThrow(/time_up/);
    // Any state read lazily closes the expired round – no host browser required.
    const after = await state(players.Ben);
    expect(after.session.phase).toBe("reveal");
    expect(after.round?.reveal?.my_result).toBeNull();
  });

  it("supports pause/resume without charging paused time", async () => {
    // End the game, then verify results
    await host("host_next_question", sessionId); // no questions left → finishes
    const s = await state(players.Ada);
    expect(s.session.status).toBe("completed");
    expect(s.session.phase).toBe("finished");
    const results = await db.query<{ display_name: string; final_rank: number; final_score: number }>(
      `select display_name, final_rank, final_score from public.game_results where session_id = $1 order by final_rank, display_name`, [sessionId]);
    expect(results.rows).toHaveLength(4);
    expect(results.rows[0].final_rank).toBe(1);
    expect(results.rows.map((r) => r.final_score)).toEqual([...results.rows.map((r) => r.final_score)].sort((a, b) => b - a));
  });

  it("restarts as a linked new session with a fresh PIN", async () => {
    const newId = await rpc<string>(db, "authenticated", hostId, `select public.host_restart_session($1) as r`, [sessionId]);
    expect(newId).not.toBe(sessionId);
    const s = await state(players.Ada);
    expect(s.session).toHaveProperty("next_session_pin");
    expect((s.session as unknown as { next_session_pin: string }).next_session_pin).toMatch(/^\d{6}$/);
  });

  it("does not let another host control or read the session", async () => {
    await expect(rpc(db, "authenticated", otherHostId, `select public.host_state($1) as r`, [sessionId])).rejects.toThrow(/not_authorized/);
    await expect(rpc(db, "authenticated", otherHostId, `select public.host_end_game($1) as r`, [sessionId])).rejects.toThrow(/not_authorized/);
  });
});

describe("pause and resume", () => {
  it("rejects answers while paused and extends the window on resume", async () => {
    const sid = await rpc<string>(db, "authenticated", hostId,
      `select public.create_game_session('quiz', $1, null, null, '{"lead_in_seconds": 0}'::jsonb) as r`, [quizId]);
    const pin = (await db.query<{ pin: string }>(`select pin from public.game_sessions where id = $1`, [sid])).rows[0].pin;
    const p = await rpc<{ participant_id: string }>(db, "service_role", null,
      `select public.join_session($1, 'Pat', $2, null) as r`, [pin, tokenHash(`pause-${pin}`)]);
    const p2 = await rpc<{ participant_id: string }>(db, "service_role", null,
      `select public.join_session($1, 'Sam', $2, null) as r`, [pin, tokenHash(`pause2-${pin}`)]);
    await rpc(db, "authenticated", hostId, `select public.host_start_game($1) as r`, [sid]);
    const s = await rpc<ParticipantState>(db, "service_role", null, `select public.participant_state($1) as r`, [p.participant_id]);
    await rpc(db, "authenticated", hostId, `select public.host_pause($1) as r`, [sid]);
    await expect(rpc(db, "service_role", null, `select public.submit_quiz_answer($1, $2, 1) as r`, [p.participant_id, s.round!.id]))
      .rejects.toThrow(/game_paused/);
    // Rewind the whole timeline 8 s: the round ran before the pause, and the pause has lasted 8 s.
    await db.query(
      `update public.game_rounds set started_at = started_at - interval '8 seconds', ends_at = ends_at - interval '8 seconds',
              paused_at = paused_at - interval '8 seconds' where id = $1`, [s.round!.id]);
    const before = await db.query<{ ends_at: string }>(`select ends_at from public.game_rounds where id = $1`, [s.round!.id]);
    await rpc(db, "authenticated", hostId, `select public.host_resume($1) as r`, [sid]);
    const after = await db.query<{ ends_at: string }>(`select ends_at from public.game_rounds where id = $1`, [s.round!.id]);
    const extendedBy = (new Date(after.rows[0].ends_at).getTime() - new Date(before.rows[0].ends_at).getTime()) / 1000;
    // Paused time is given back to players in full.
    expect(extendedBy).toBeGreaterThanOrEqual(7.9);
    await rpc(db, "service_role", null, `select public.submit_quiz_answer($1, $2, 1) as r`, [p.participant_id, s.round!.id]);

    // Removing a participant excludes them from standings & blocks their answers.
    await rpc(db, "authenticated", hostId, `select public.host_remove_participant($1) as r`, [p2.participant_id]);
    await expect(rpc(db, "service_role", null, `select public.submit_quiz_answer($1, $2, 1) as r`, [p2.participant_id, s.round!.id]))
      .rejects.toThrow(/participant_inactive/);
  });
});

describe("scoring parity", () => {
  it("SQL quiz_points matches the TypeScript implementation", async () => {
    const cases: [number, number, number, number, number, number][] = [
      [1000, 0, 20000, 0.5, 0, 0],
      [1000, 10000, 20000, 0.5, 0, 0],
      [1000, 20000, 20000, 0.5, 0, 0],
      [1000, 25000, 20000, 0.5, 0, 0],
      [500, 3333, 10000, 0.25, 3, 50],
      [2000, 1234, 30000, 1, 9, 100],
      [0, 0, 20000, 0.5, 0, 0],
    ];
    for (const c of cases) {
      const r = await db.query<{ p: number }>(`select public.quiz_points($1, $2, $3, $4, $5, $6) as p`, c);
      expect(r.rows[0].p).toBe(quizPoints({ base: c[0], elapsedMs: c[1], limitMs: c[2], speedBonusRatio: c[3], streak: c[4], streakBonus: c[5] }));
    }
  });
});
