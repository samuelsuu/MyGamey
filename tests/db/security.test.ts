/**
 * Database security: RLS isolation, function privileges, role management, rate limiting,
 * PIN uniqueness among live sessions, and simultaneous-submission safety.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { as, createTestDb, createUser, rpc, tokenHash, type Db } from "./harness";

let db: Db;
let superId: string;
let adminId: string;
let hostId: string;
let host2Id: string;
let nobodyId: string;
let quizId: string;
let sessionId: string;
let pin: string;

const QUIZ = {
  title: "Security Quiz",
  questions: [{ question_type: "true_false", prompt: "Safe?", time_limit_seconds: 30, points: 1000,
    options: [{ label: "True", is_correct: true }, { label: "False", is_correct: false }] }],
};

beforeAll(async () => {
  db = await createTestDb();
  superId = await createUser(db, "super@harvest.test", "super_admin");
  adminId = await createUser(db, "admin@harvest.test", "admin");
  hostId = await createUser(db, "host@harvest.test", "host");
  host2Id = await createUser(db, "host2@harvest.test", "host");
  nobodyId = await createUser(db, "nobody@harvest.test");
  quizId = await rpc<string>(db, "authenticated", hostId, `select public.save_quiz($1::jsonb) as r`, [JSON.stringify(QUIZ)]);
  sessionId = await rpc<string>(db, "authenticated", hostId,
    `select public.create_game_session('quiz', $1, null, null, '{"lead_in_seconds":0}'::jsonb) as r`, [quizId]);
  pin = (await db.query<{ pin: string }>(`select pin from public.game_sessions where id = $1`, [sessionId])).rows[0].pin;
  await rpc(db, "service_role", null, `select public.join_session($1, 'Player', $2, '127') as r`, [pin, tokenHash("sec-player")]);
});

describe("anonymous browsers", () => {
  const tables = ["profiles", "admin_roles", "quizzes", "quiz_questions", "quiz_options", "game_sessions",
    "game_rounds", "participant_answers", "game_scores", "color_challenges", "color_submissions", "game_results"];

  it.each(tables)("cannot read %s", async (table) => {
    const res = await as(db, "anon", null, (tx) => tx.query(`select * from public.${table}`));
    expect(res.rows).toHaveLength(0);
  });

  it("cannot read participant tokens at all", async () => {
    await expect(as(db, "anon", null, (tx) => tx.query(`select token_hash from public.game_participants`)))
      .rejects.toThrow(/permission denied/);
    await expect(as(db, "authenticated", hostId, (tx) => tx.query(`select token_hash from public.game_participants`)))
      .rejects.toThrow(/permission denied/);
  });

  it.each([
    [`select public.join_session('123456', 'x', '${"a".repeat(64)}', null)`],
    [`select public.submit_quiz_answer(gen_random_uuid(), gen_random_uuid(), 0)`],
    [`select public.participant_state(gen_random_uuid())`],
    [`select public.check_rate_limit('k', 1, 1)`],
    [`select public.create_game_session('color')`],
    [`select public._close_round(gen_random_uuid())`],
  ])("cannot execute server-only function: %s", async (sql) => {
    await expect(as(db, "anon", null, (tx) => tx.query(sql))).rejects.toThrow(/permission denied/);
  });

  it("authenticated users cannot call participant or internal functions either", async () => {
    await expect(as(db, "authenticated", hostId, (tx) =>
      tx.query(`select public.submit_quiz_answer(gen_random_uuid(), gen_random_uuid(), 0)`))).rejects.toThrow(/permission denied/);
    await expect(as(db, "authenticated", hostId, (tx) =>
      tx.query(`select public._finish_session($1)`, [sessionId]))).rejects.toThrow(/permission denied/);
  });
});

describe("staff isolation", () => {
  it("a signed-in user without a role cannot create sessions or quizzes", async () => {
    await expect(rpc(db, "authenticated", nobodyId, `select public.create_game_session('color') as r`)).rejects.toThrow(/not_authorized/);
    await expect(rpc(db, "authenticated", nobodyId, `select public.save_quiz($1::jsonb) as r`, [JSON.stringify(QUIZ)]))
      .rejects.toThrow(/not_authorized/);
  });

  it("hosts only see their own sessions; admins see all", async () => {
    const own = await as(db, "authenticated", hostId, (tx) => tx.query(`select id from public.game_sessions`));
    const other = await as(db, "authenticated", host2Id, (tx) => tx.query(`select id from public.game_sessions`));
    const admin = await as(db, "authenticated", adminId, (tx) => tx.query(`select id from public.game_sessions`));
    expect(own.rows).toHaveLength(1);
    expect(other.rows).toHaveLength(0);
    expect(admin.rows).toHaveLength(1);
    const participants = await as(db, "authenticated", host2Id, (tx) => tx.query(`select id from public.game_participants`));
    expect(participants.rows).toHaveLength(0);
  });

  it("nobody can write live game tables directly", async () => {
    await expect(as(db, "authenticated", hostId, (tx) =>
      tx.query(`update public.game_scores set score = 999999`))).rejects.toThrow(/permission denied/);
    await expect(as(db, "authenticated", adminId, (tx) =>
      tx.query(`insert into public.game_results (session_id, display_name, final_rank, final_score) values ($1, 'x', 1, 1)`, [sessionId])))
      .rejects.toThrow(/permission denied/);
  });

  it("admins can publish quizzes, hosts cannot", async () => {
    await as(db, "authenticated", adminId, (tx) => tx.query(`update public.quizzes set is_published = true where id = $1`, [quizId]));
    const visible = await as(db, "authenticated", host2Id, (tx) => tx.query(`select id from public.quizzes where id = $1`, [quizId]));
    expect(visible.rows).toHaveLength(1);
    // Published ≠ editable.
    const upd = await as(db, "authenticated", host2Id, (tx) => tx.query(`update public.quizzes set title = 'hacked' where id = $1`, [quizId]));
    expect(upd.affectedRows ?? 0).toBe(0);
  });
});

describe("role management", () => {
  it("only super admins can grant admin roles; nobody can change their own role", async () => {
    await expect(rpc(db, "authenticated", adminId, `select public.set_user_role($1, 'admin') as r`, [nobodyId])).rejects.toThrow(/not_authorized/);
    await rpc(db, "authenticated", adminId, `select public.set_user_role($1, 'host') as r`, [nobodyId]);
    await expect(rpc(db, "authenticated", hostId, `select public.set_user_role($1, 'host') as r`, [host2Id])).rejects.toThrow(/not_authorized/);
    await expect(rpc(db, "authenticated", superId, `select public.set_user_role($1, 'host') as r`, [superId])).rejects.toThrow(/cannot_change_own_role/);
    await rpc(db, "authenticated", superId, `select public.set_user_role($1, 'admin') as r`, [nobodyId]);
    await expect(rpc(db, "authenticated", adminId, `select public.revoke_user_role($1) as r`, [nobodyId])).rejects.toThrow(/not_authorized/);
    await rpc(db, "authenticated", superId, `select public.revoke_user_role($1) as r`, [nobodyId]);
    const roles = await db.query(`select * from public.admin_roles where user_id = $1`, [nobodyId]);
    expect(roles.rows).toHaveLength(0);
  });
});

describe("infrastructure", () => {
  it("rate limits within a fixed window", async () => {
    const results: boolean[] = [];
    for (let i = 0; i < 5; i++) {
      results.push(await rpc<boolean>(db, "service_role", null, `select public.check_rate_limit('join:ip1', 3, 60) as r`));
    }
    expect(results).toEqual([true, true, true, false, false]);
    expect(await rpc<boolean>(db, "service_role", null, `select public.check_rate_limit('join:ip2', 3, 60) as r`)).toBe(true);
  });

  it("generates unique PINs for live sessions and allows reuse after completion", async () => {
    const pins = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const id = await rpc<string>(db, "authenticated", host2Id, `select public.create_game_session('color') as r`);
      const p = (await db.query<{ pin: string }>(`select pin from public.game_sessions where id = $1`, [id])).rows[0].pin;
      expect(p).toMatch(/^[1-9]\d{5}$/);
      pins.add(p);
    }
    expect(pins.size).toBe(40);
    // The partial unique index is the hard guarantee.
    const [first] = [...pins];
    await expect(db.query(`insert into public.game_sessions (pin, game_type, title) values ($1, 'color', 'dup')`, [first]))
      .rejects.toThrow(/duplicate key/);
    await db.query(`update public.game_sessions set status = 'completed' where pin = $1`, [first]);
    await db.query(`insert into public.game_sessions (pin, game_type, title) values ($1, 'color', 'reuse')`, [first]);
  });

  it("cleanup cancels expired lobbies", async () => {
    const id = await rpc<string>(db, "authenticated", host2Id, `select public.create_game_session('color') as r`);
    await db.query(`update public.game_sessions set expires_at = now() - interval '1 minute' where id = $1`, [id]);
    const n = await rpc<number>(db, "service_role", null, `select public.cleanup_stale_sessions() as r`);
    expect(n).toBeGreaterThanOrEqual(1);
    const s = await db.query<{ status: string }>(`select status from public.game_sessions where id = $1`, [id]);
    expect(s.rows[0].status).toBe("cancelled");
  });
});

// PGlite is a single connection, so requests here are interleaved rather than truly parallel.
// Real-concurrency safety rests on the (round_id, participant_id) unique constraint and the
// conditional `closed_at is null` update; scripts/load-test.ts exercises it against Supabase.
describe("replayed and interleaved submissions", () => {
  it("scores every answer exactly once with no duplicates", async () => {
    const sid = await rpc<string>(db, "authenticated", hostId,
      `select public.create_game_session('quiz', $1, null, null, '{"lead_in_seconds":0}'::jsonb) as r`, [quizId]);
    const p = (await db.query<{ pin: string }>(`select pin from public.game_sessions where id = $1`, [sid])).rows[0].pin;
    const ids: string[] = [];
    for (let i = 0; i < 30; i++) {
      const r = await rpc<{ participant_id: string }>(db, "service_role", null,
        `select public.join_session($1, $2, $3, null) as r`, [p, `P${i}`, tokenHash(`race-${sid}-${i}`)]);
      ids.push(r.participant_id);
    }
    await rpc(db, "authenticated", hostId, `select public.host_start_game($1) as r`, [sid]);
    const roundId = (await db.query<{ current_round_id: string }>(`select current_round_id from public.game_sessions where id = $1`, [sid])).rows[0].current_round_id;

    // Every player fires twice (double-tap / replayed request), interleaved with others.
    const outcomes: string[] = [];
    for (const id of [...ids, ...ids.slice().reverse()]) {
      outcomes.push(await rpc(db, "service_role", null, `select public.submit_quiz_answer($1, $2, 0) as r`, [id, roundId])
        .then(() => "ok", (e: Error) => e.message));
    }
    expect(outcomes.filter((o) => o === "ok")).toHaveLength(30);
    expect(outcomes.filter((o) => /already_answered/.test(o))).toHaveLength(30);

    await rpc(db, "service_role", null, `select public.sync_session($1) as r`, [sid]);
    await rpc(db, "service_role", null, `select public.sync_session($1) as r`, [sid]);
    const scores = await db.query<{ total: number; n: number }>(
      `select sum(score)::int as total, count(*) filter (where answered_count = 1)::int as n from public.game_scores where session_id = $1`, [sid]);
    const answers = await db.query<{ total: number }>(`select sum(points)::int as total from public.participant_answers where round_id = $1`, [roundId]);
    expect(scores.rows[0].n).toBe(30);
    expect(scores.rows[0].total).toBe(answers.rows[0].total);
  });
});
