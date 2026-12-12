/**
 * Application error codes. The database raises short codes (e.g. `raise exception 'time_up'`);
 * the API maps them to HTTP statuses and friendly, player-facing copy.
 */
export const ERROR_CATALOG = {
  // generic
  validation_error: [400, "Some details look off. Please check and try again."],
  unauthenticated: [401, "Please sign in to continue."],
  not_authorized: [403, "You don't have permission to do that."],
  rate_limited: [429, "Whoa, slow down a little and try again in a moment."],
  internal_error: [500, "Something went wrong on our side. Please try again."],
  not_configured: [503, "The game server isn't configured yet."],
  // players & lobby
  invalid_token: [401, "Your game pass has expired. Please join again."],
  session_not_found: [404, "We couldn't find a live game with that PIN."],
  name_taken: [409, "That name is already taken in this game. Try another!"],
  invalid_name: [400, "Names need to be between 1 and 24 characters."],
  session_full: [409, "This game is full."],
  late_join_disabled: [409, "This game has already started."],
  participant_inactive: [403, "You're no longer part of this game."],
  participant_not_found: [404, "We couldn't find you in this game."],
  // gameplay
  game_paused: [409, "The host has paused the game."],
  game_not_active: [409, "The game isn't running right now."],
  round_closed: [409, "Time's up for this question."],
  round_not_started: [409, "Hold on – the question hasn't started yet."],
  time_up: [409, "Time's up!"],
  already_answered: [409, "You've already locked in an answer."],
  invalid_option: [400, "That answer isn't one of the options."],
  challenge_not_found: [404, "That challenge isn't yours or no longer exists."],
  invalid_mode: [400, "That challenge doesn't belong to this game mode."],
  stale_level: [409, "Your level changed – fetching a fresh challenge."],
  // host
  invalid_state: [409, "That action isn't available right now."],
  no_participants: [409, "Wait for at least one player to join."],
  quiz_not_found: [404, "That quiz no longer exists."],
  quiz_empty: [400, "Add at least one question to this quiz first."],
  invalid_settings: [400, "Those game settings aren't valid."],
  pin_exhausted: [503, "Couldn't allocate a game PIN. Please try again."],
  // authoring & admin
  invalid_quiz: [400, "The quiz data isn't valid."],
  exactly_one_correct: [400, "Each question needs exactly one correct answer."],
  invalid_option_count: [400, "Multiple choice needs 2–4 answers; true/false needs exactly 2."],
  too_many_questions: [400, "A quiz can have at most 100 questions."],
  only_admin_can_publish: [403, "Only administrators can publish or unpublish quizzes."],
  cannot_change_own_role: [400, "You can't change your own role."],
  user_not_found: [404, "No account found for that user."],
} as const satisfies Record<string, readonly [number, string]>;

export type ErrorCode = keyof typeof ERROR_CATALOG;

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && value in ERROR_CATALOG;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: ErrorCode, details?: unknown, message?: string) {
    const [status, friendly] = ERROR_CATALOG[code];
    super(message ?? friendly);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/** Converts a Supabase/PostgREST error (with a raised code as its message) into an AppError. */
export function toAppError(error: { message?: string; code?: string } | null | undefined): AppError {
  const raw = (error?.message ?? "").trim();
  if (isErrorCode(raw)) return new AppError(raw);
  // Unique violations that escaped a function's own handling.
  if (error?.code === "23505") return new AppError("validation_error", undefined, "That already exists.");
  if (error?.code === "42501") return new AppError("not_authorized");
  return new AppError("internal_error", raw || undefined);
}

/** Shape of every API error response. */
export interface ApiErrorBody {
  error: { code: ErrorCode; message: string; details?: unknown };
}
