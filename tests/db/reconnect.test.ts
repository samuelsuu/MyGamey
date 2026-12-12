/**
 * Reconnection & connection status: a player who drops (tab closed, network lost) keeps
 * their identity and score; the host sees them disconnected and then reconnected.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, createUser, rpc, tokenHash, type Db } from "./harness";

let db: Db;
let hostId: string;

beforeAll(async () => {
  db = await createTestDb();
  hostId = await createUser(db, "host@harvest.test", "host");
});

interface PState {
  me: { id: string; score: number; status: string };
  session: { status: string };
}
interface HState {
  participants: { id: string; connected: boolean; status: string }[];
}

describe("reconnection", () => {
  it("restores the same participant and score after a disconnect", async () => {
    const quizId = await rpc<string>(db, "authenticated", hostId, `select public.save_quiz($1::jsonb) as r`, [
      JSON.stringify({
        title: "Reconnect",
        questions: [{ question_type: "true_false", prompt: "Ok?", time_limit_seconds: 30, points: 1000, options: [{ label: "True", is_correct: true }, { label: "False", is_correct: false }] }],
      }),
    ]);
    const sid = await rpc<string>(db, "authenticated", hostId, `select public.create_game_session('quiz', $1, null, null, '{"lead_in_seconds":0}'::jsonb) as r`, [quizId]);
    const pin = (await db.query<{ pin: string }>(`select pin from public.game_sessions where id = $1`, [sid])).rows[0].pin;
    const hash = tokenHash(`reconnect-${sid}`);
    const joined = await rpc<{ participant_id: string }>(db, "service_role", null, `select public.join_session($1, 'Nia', $2, null) as r`, [pin, hash]);
    await rpc(db, "service_role", null, `select public.join_session($1, 'Other', $2, null) as r`, [pin, tokenHash(`other-${sid}`)]);
    await rpc(db, "authenticated", hostId, `select public.host_start_game($1) as r`, [sid]);
    const roundId = (await db.query<{ current_round_id: string }>(`select current_round_id from public.game_sessions where id = $1`, [sid])).rows[0].current_round_id;
    await rpc(db, "service_role", null, `select public.submit_quiz_answer($1, $2, 0) as r`, [joined.participant_id, roundId]);
    await rpc(db, "authenticated", hostId, `select public.host_close_question($1) as r`, [sid]);
    const before = await rpc<PState>(db, "service_role", null, `select public.participant_state($1) as r`, [joined.participant_id]);
    expect(before.me.score).toBeGreaterThan(0);

    // Tab closed → soft leave (sendBeacon). Host sees them as disconnected.
    await rpc(db, "service_role", null, `select public.leave_session($1, true) as r`, [joined.participant_id]);
    const host1 = await rpc<HState>(db, "authenticated", hostId, `select public.host_state($1) as r`, [sid]);
    expect(host1.participants.find((p) => p.id === joined.participant_id)?.connected).toBe(false);

    // Reopen: the server resolves the stored token hash back to the same participant.
    const found = await db.query<{ id: string }>(`select id from public.game_participants where token_hash = $1`, [hash]);
    expect(found.rows[0].id).toBe(joined.participant_id);
    const after = await rpc<PState>(db, "service_role", null, `select public.participant_state($1) as r`, [joined.participant_id]);
    expect(after.me.id).toBe(joined.participant_id);
    expect(after.me.score).toBe(before.me.score);
    expect(after.me.status).toBe("active");

    // The state read doubles as a heartbeat → connected again.
    const host2 = await rpc<HState>(db, "authenticated", hostId, `select public.host_state($1) as r`, [sid]);
    expect(host2.participants.find((p) => p.id === joined.participant_id)?.connected).toBe(true);
  });

  it("keeps points but leaves 'active' counts after an explicit leave", async () => {
    const sid = await rpc<string>(db, "authenticated", hostId, `select public.create_game_session('color', null, null, null, '{"lead_in_seconds":0}'::jsonb) as r`);
    const pin = (await db.query<{ pin: string }>(`select pin from public.game_sessions where id = $1`, [sid])).rows[0].pin;
    const p = await rpc<{ participant_id: string }>(db, "service_role", null, `select public.join_session($1, 'Leaver', $2, null) as r`, [pin, tokenHash(`leaver-${sid}`)]);
    await rpc(db, "service_role", null, `select public.leave_session($1, false) as r`, [p.participant_id]);
    const st = await rpc<PState>(db, "service_role", null, `select public.participant_state($1) as r`, [p.participant_id]);
    expect(st.me.status).toBe("left");
    // The name stays reserved so nobody can impersonate them in this session.
    await expect(rpc(db, "service_role", null, `select public.join_session($1, 'leaver', $2, null) as r`, [pin, tokenHash(`imp-${sid}`)])).rejects.toThrow(/name_taken/);
  });
});
