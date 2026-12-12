import { z } from "zod";
import { COLOR_KEYS } from "@/features/color-game/engine";

/** Shared Zod schemas: used by API routes (server) and forms (client). */

export const pinSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/\s+/g, ""))
  .pipe(z.string().regex(/^[1-9]\d{5}$/, "Game PINs are 6 digits"));

export const displayNameSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(1, "Enter a name")
      .max(24, "Keep it to 24 characters")
      .regex(/^[\p{L}\p{N}\p{Emoji_Presentation} .,'!?_-]+$/u, "Letters, numbers and simple punctuation only"),
  );

export const avatarSeedSchema = z.number().int().min(0).max(999_999);

export const joinSchema = z.object({ pin: pinSchema, displayName: displayNameSchema, avatarSeed: avatarSeedSchema.optional() });

export const answerSchema = z.object({
  roundId: z.uuid(),
  optionIndex: z.number().int().min(0).max(3),
});

export const colorSubmitSchema = z.object({
  challengeId: z.uuid(),
  selection: z.union([
    z.object({ index: z.number().int().min(0).max(15) }),
    z.object({ sequence: z.array(z.enum(COLOR_KEYS)).min(1).max(40) }),
  ]),
});

export const colorModeSchema = z.enum(["reaction", "memory", "reverse"]);

export const createSessionSchema = z.discriminatedUnion("gameType", [
  z.object({
    gameType: z.literal("quiz"),
    quizId: z.uuid(),
    title: z.string().trim().max(120).optional(),
    eventName: z.string().trim().max(80).optional(),
    settings: z
      .object({
        lead_in_seconds: z.number().int().min(0).max(10).optional(),
        max_participants: z.number().int().min(2).max(1000).optional(),
        allow_late_join: z.boolean().optional(),
        auto_advance: z.boolean().optional(),
        reveal_seconds: z.number().int().min(2).max(60).optional(),
        leaderboard_seconds: z.number().int().min(2).max(60).optional(),
        scoring_mode: z.enum(["speed", "first_correct"]).optional(),
        time_limit_seconds: z.number().int().min(5).max(120).nullable().optional(),
      })
      .default({}),
  }),
  z.object({
    gameType: z.literal("color"),
    title: z.string().trim().max(120).optional(),
    eventName: z.string().trim().max(80).optional(),
    settings: z.object({
      mode: colorModeSchema,
      duration_seconds: z.number().int().min(30).max(600),
      lives: z.number().int().min(1).max(10),
      max_participants: z.number().int().min(2).max(1000).optional(),
      allow_late_join: z.boolean().optional(),
    }),
  }),
]);
export type CreateSessionInput = z.infer<typeof createSessionSchema>;

export const HOST_ACTIONS = ["start", "next", "close", "leaderboard", "pause", "resume", "end", "cancel", "restart"] as const;
export type HostAction = (typeof HOST_ACTIONS)[number];
export const hostActionSchema = z.object({ action: z.enum(HOST_ACTIONS) });

// ---------------------------------------------------------------------------
// Quiz editor
// ---------------------------------------------------------------------------
export const quizOptionSchema = z.object({
  label: z.string().trim().min(1, "Answer text is required").max(120),
  is_correct: z.boolean(),
});

export const quizQuestionSchema = z
  .object({
    id: z.uuid().optional(),
    question_type: z.enum(["multiple_choice", "true_false"]),
    prompt: z.string().trim().min(1, "Question text is required").max(300),
    image_url: z.union([z.url(), z.literal("")]).optional(),
    time_limit_seconds: z.number().int().min(5).max(120),
    points: z.number().int().min(0).max(2000),
    options: z.array(quizOptionSchema).min(2).max(4),
  })
  .superRefine((q, ctx) => {
    if (q.options.filter((o) => o.is_correct).length !== 1) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "Mark exactly one correct answer" });
    }
    if (q.question_type === "true_false" && q.options.length !== 2) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "True/false questions have exactly two answers" });
    }
  });

export const quizSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, "Give your quiz a title").max(120),
  description: z.string().trim().max(500).optional().default(""),
  category_id: z.union([z.uuid(), z.literal("")]).optional().default(""),
  cover_image_url: z.union([z.url(), z.literal("")]).optional().default(""),
  scoring: z.object({
    speed_bonus_ratio: z.number().min(0).max(1),
    streak_bonus: z.number().int().min(0).max(500),
  }),
  questions: z.array(quizQuestionSchema).max(100),
});
export type QuizInput = z.infer<typeof quizSchema>;
export type QuizFormValues = z.input<typeof quizSchema>;

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(60),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
});

export const roleSchema = z.object({
  userId: z.uuid(),
  role: z.enum(["super_admin", "admin", "host"]).nullable(),
});

export const inviteSchema = z.object({
  email: z.email(),
  role: z.enum(["admin", "host"]),
});
