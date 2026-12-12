/**
 * Data-transfer types. These mirror the JSON built by the database snapshot functions
 * (public.participant_state / public.host_state) and therefore use snake_case keys.
 */
import type { ChallengePayload, ColorKey } from "@/features/color-game/engine";
import type { ColorMode, QuizScoringConfig } from "@/lib/scoring";

export type GameType = "quiz" | "color";
export type SessionStatus = "waiting" | "active" | "paused" | "completed" | "cancelled";
export type GamePhase = "lobby" | "question" | "reveal" | "leaderboard" | "playing" | "finished";
export type ParticipantStatus = "active" | "removed" | "left";
export type QuestionType = "multiple_choice" | "true_false";
export type AppRole = "super_admin" | "admin" | "host";
export type ScoringMode = "speed" | "first_correct";

export interface RoundWinner {
  participant_id: string;
  display_name: string;
  avatar_seed: number;
  response_ms: number;
  points: number;
}

export interface LeaderboardEntry {
  participant_id: string;
  display_name: string;
  avatar_seed: number;
  score: number;
  previous_score: number;
  rank: number;
  previous_rank: number | null;
  correct_count: number;
  streak: number;
  lives: number;
  level: number;
  finished: boolean;
}

export interface SessionSummary {
  id: string;
  pin: string;
  title: string;
  event_name: string | null;
  game_type: GameType;
  status: SessionStatus;
  phase: GamePhase;
  state_version: number;
  started_at: string | null;
  ended_at: string | null;
  next_session_pin: string | null;
}

export interface OptionDistribution {
  index: number;
  count: number;
}

// ---------------------------------------------------------------------------
// Player view
// ---------------------------------------------------------------------------
export interface PlayerRound {
  id: string;
  number: number;
  total: number;
  prompt: string;
  image_url: string | null;
  question_type: QuestionType;
  time_limit_seconds: number;
  points: number;
  started_at: string;
  ends_at: string;
  paused_at: string | null;
  closed: boolean;
  options: { index: number; label: string }[];
  my_answer: { option_index: number } | null;
  reveal: null | {
    correct_indices: number[];
    my_result: { is_correct: boolean; points: number; response_ms: number } | null;
    distribution: OptionDistribution[];
  };
}

export interface ColorChallengeDTO {
  id: string;
  seq: number;
  mode: ColorMode;
  level: number;
  payload: ChallengePayload;
  display_ms: number;
  time_limit_ms: number;
  issued_at: string;
  expires_at: string;
}

export interface PlayerColorState {
  round: { id: string; started_at: string; ends_at: string; paused_at: string | null; closed: boolean };
  open_challenge: ColorChallengeDTO | null;
}

export interface PlayerMe {
  id: string;
  display_name: string;
  status: ParticipantStatus;
  avatar_seed: number;
  score: number;
  previous_score: number;
  rank: number;
  previous_rank: number | null;
  streak: number;
  best_streak: number;
  lives: number;
  level: number;
  correct_count: number;
  answered_count: number;
  finished: boolean;
}

export interface ParticipantState {
  server_now: string;
  session: SessionSummary & {
    settings: { mode: ColorMode | null; duration_seconds: number | null; lives: number | null; total_questions: number | null };
    participant_count: number;
    /** Server time the reveal/leaderboard screen auto-advances (null when not counting down). */
    auto_next_at: string | null;
    scoring_mode: ScoringMode;
  };
  me: PlayerMe;
  round: PlayerRound | null;
  color: PlayerColorState | null;
  leaderboard: LeaderboardEntry[];
  /** "First correct takes the points" winner of the current question (after it closes). */
  round_winner: RoundWinner | null;
}

export interface JoinResult {
  token: string;
  participantId: string;
  sessionId: string;
  gameType: GameType;
  displayName: string;
}

export interface AnswerReceipt {
  accepted: true;
  round_id: string;
  option_index: number;
  response_ms: number;
}

export type ColorIssueResult =
  | { status: "issued" | "existing"; challenge: ColorChallengeDTO }
  | { status: "finished" };

export interface ColorSubmitResult {
  correct: boolean;
  expired: boolean;
  points: number;
  expected: { valid?: number[]; sequence?: ColorKey[] };
  score: number;
  lives: number;
  streak: number;
  level: number;
  finished: boolean;
}

// ---------------------------------------------------------------------------
// Host view
// ---------------------------------------------------------------------------
export interface QuestionSnapshot {
  question_id: string;
  prompt: string;
  image_url: string | null;
  question_type: QuestionType;
  time_limit_seconds: number;
  points: number;
  options: { index: number; label: string; is_correct: boolean }[];
}

export interface HostRound {
  id: string;
  number: number;
  total: number;
  question: QuestionSnapshot | null;
  started_at: string;
  ends_at: string;
  paused_at: string | null;
  closed: boolean;
  answer_count: number;
  distribution: OptionDistribution[];
}

export interface HostParticipant {
  id: string;
  display_name: string;
  status: ParticipantStatus;
  avatar_seed: number;
  joined_at: string;
  last_seen_at: string;
  connected: boolean;
  score: number;
  previous_score: number;
  rank: number | null;
  previous_rank: number | null;
  correct_count: number;
  answered_count: number;
  streak: number;
  lives: number;
  level: number;
  finished: boolean;
  answered_current: boolean;
}

export interface HostSessionSettings {
  scoring?: QuizScoringConfig;
  total_questions?: number;
  lead_in_seconds?: number;
  max_participants?: number;
  allow_late_join?: boolean;
  mode?: ColorMode;
  duration_seconds?: number;
  lives?: number;
  auto_advance?: boolean;
  reveal_seconds?: number;
  leaderboard_seconds?: number;
  scoring_mode?: ScoringMode;
  time_limit_seconds?: number | null;
}

export interface HostState {
  server_now: string;
  session: Omit<SessionSummary, "next_session_pin"> & {
    settings: HostSessionSettings;
    quiz_id: string | null;
    next_session_id: string | null;
    next_session_pin: string | null;
    created_at: string;
    expires_at: string;
    auto_next_at: string | null;
  };
  round: HostRound | null;
  participants: HostParticipant[];
  leaderboard: LeaderboardEntry[];
  /** "First correct takes the points" winner of the current question (after it closes). */
  round_winner: RoundWinner | null;
}

/** Realtime broadcast payload (hint only – never contains answers). */
export interface SessionSignal {
  version: number;
  event: string;
  status: SessionStatus;
  phase: GamePhase;
}
