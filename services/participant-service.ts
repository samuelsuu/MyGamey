import "server-only";

import { generateChallenge } from "@/features/color-game/engine";
import { AppError, toAppError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import type { ColorMode } from "@/lib/scoring";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { generateParticipantToken, hashToken, isWellFormedToken } from "@/lib/tokens";
import type {
  AnswerReceipt,
  ColorIssueResult,
  ColorSubmitResult,
  GameType,
  JoinResult,
  ParticipantState,
} from "@/types/game";

/**
 * Player-facing game service. Every function here runs on the server with the service role,
 * and only after the caller's identity has been resolved from their secret token.
 */

export interface AuthenticatedParticipant {
  participantId: string;
  sessionId: string;
}

export async function lookupPin(pin: string, ipHash: string) {
  await enforceRateLimit("pinLookup", ipHash);
  const { data, error } = await getAdminSupabase()
    .from("game_sessions")
    .select("id, title, game_type, status, event_name")
    .eq("pin", pin)
    .in("status", ["waiting", "active", "paused"])
    .maybeSingle();
  if (error) throw toAppError(error);
  if (!data) throw new AppError("session_not_found");
  return data as { id: string; title: string; game_type: GameType; status: string; event_name: string | null };
}

export async function joinGame(input: { pin: string; displayName: string; ipHash: string; avatarSeed?: number }): Promise<JoinResult> {
  await enforceRateLimit("joinPerIp", input.ipHash);
  await enforceRateLimit("joinPerPin", input.pin);

  const token = generateParticipantToken();
  const { data, error } = await getAdminSupabase().rpc("join_session", {
    p_pin: input.pin,
    p_display_name: input.displayName,
    p_token_hash: hashToken(token),
    p_ip_hash: input.ipHash,
  });
  if (error) throw toAppError(error);
  const row = data as { participant_id: string; session_id: string; game_type: GameType; display_name: string };
  if (input.avatarSeed !== undefined) {
    // Cosmetic only: the player's chosen avatar (validated integer). Failure is non-fatal.
    await getAdminSupabase().from("game_participants").update({ avatar_seed: input.avatarSeed }).eq("id", row.participant_id);
  }
  return {
    token,
    participantId: row.participant_id,
    sessionId: row.session_id,
    gameType: row.game_type,
    displayName: row.display_name,
  };
}

/** Resolves a bearer token to a participant of the given session. Never trusts client-sent ids. */
export async function authenticateParticipant(token: string | null, sessionId: string): Promise<AuthenticatedParticipant> {
  if (!isWellFormedToken(token)) throw new AppError("invalid_token");
  const { data, error } = await getAdminSupabase()
    .from("game_participants")
    .select("id, session_id")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (error) throw toAppError(error);
  if (!data || data.session_id !== sessionId) throw new AppError("invalid_token");
  return { participantId: data.id as string, sessionId: data.session_id as string };
}

export async function getParticipantState(participant: AuthenticatedParticipant): Promise<ParticipantState> {
  await enforceRateLimit("state", participant.participantId);
  const { data, error } = await getAdminSupabase().rpc("participant_state", { p_participant_id: participant.participantId });
  if (error) throw toAppError(error);
  return data as ParticipantState;
}

export async function submitQuizAnswer(
  participant: AuthenticatedParticipant,
  roundId: string,
  optionIndex: number,
): Promise<AnswerReceipt> {
  await enforceRateLimit("answer", participant.participantId);
  const admin = getAdminSupabase();
  const { data, error } = await admin.rpc("submit_quiz_answer", {
    p_participant_id: participant.participantId,
    p_round_id: roundId,
    p_option_index: optionIndex,
  });
  if (error) throw toAppError(error);
  // Separate transaction: closes the round early if this was the last outstanding answer.
  await admin.rpc("sync_session", { p_session_id: participant.sessionId });
  return data as AnswerReceipt;
}

async function readColorContext(participantId: string): Promise<{ level: number; mode: ColorMode }> {
  const { data, error } = await getAdminSupabase()
    .from("game_scores")
    .select("level, game_sessions!inner(settings)")
    .eq("participant_id", participantId)
    .single();
  if (error) throw toAppError(error);
  const session = (Array.isArray(data.game_sessions) ? data.game_sessions[0] : data.game_sessions) as {
    settings: { mode?: ColorMode };
  };
  return { level: data.level as number, mode: session.settings.mode ?? "reaction" };
}

/**
 * Issues the player's next colour challenge. Content is generated here on the server, and the
 * expected answer is stored in the database only. Retries once if the level moved concurrently.
 */
export async function requestColorChallenge(participant: AuthenticatedParticipant): Promise<ColorIssueResult> {
  await enforceRateLimit("colorAction", participant.participantId);
  const admin = getAdminSupabase();
  for (let attempt = 0; attempt < 2; attempt++) {
    const { level, mode } = await readColorContext(participant.participantId);
    const challenge = generateChallenge(mode, level);
    const { data, error } = await admin.rpc("issue_color_challenge", {
      p_participant_id: participant.participantId,
      p_mode: mode,
      p_level: level,
      p_payload: challenge.payload,
      p_expected: challenge.expected,
      p_display_ms: challenge.displayMs,
      p_time_limit_ms: challenge.timeLimitMs,
    });
    if (!error) {
      const result = data as ColorIssueResult;
      if (result.status === "finished") {
        await admin.rpc("sync_session", { p_session_id: participant.sessionId });
      }
      return result;
    }
    const appError = toAppError(error);
    if (appError.code !== "stale_level" || attempt === 1) throw appError;
  }
  throw new AppError("internal_error");
}

export async function submitColorAnswer(
  participant: AuthenticatedParticipant,
  challengeId: string,
  selection: { index: number } | { sequence: string[] },
): Promise<ColorSubmitResult> {
  await enforceRateLimit("colorAction", participant.participantId);
  const admin = getAdminSupabase();
  const { data, error } = await admin.rpc("submit_color_answer", {
    p_participant_id: participant.participantId,
    p_challenge_id: challengeId,
    p_selection: selection,
  });
  if (error) throw toAppError(error);
  const result = data as ColorSubmitResult;
  if (result.finished) {
    // Ends the session early if this player was the last one with lives left.
    await admin.rpc("sync_session", { p_session_id: participant.sessionId });
  }
  return result;
}

export async function leaveGame(participant: AuthenticatedParticipant, soft: boolean): Promise<void> {
  const { error } = await getAdminSupabase().rpc("leave_session", {
    p_participant_id: participant.participantId,
    p_soft: soft,
  });
  if (error) throw toAppError(error);
}
