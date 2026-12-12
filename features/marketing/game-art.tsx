import { AnswerShape, ANSWER_STYLES } from "@/features/quiz/answer-styles";
import { COLORS } from "@/features/color-game/engine";
import { cn } from "@/utils/cn";

/** Illustrations for the game cards – built from the real game UI vocabulary. */
export function QuizArt() {
  return (
    <div className="absolute inset-0 bg-[#ffe1c7] bg-seeds p-5">
      <div className="mx-auto flex h-full max-w-xs flex-col gap-2.5">
        <div className="rotate-[-1.5deg] rounded-2xl border-2 border-ink bg-white px-4 py-3 text-center font-display text-sm font-extrabold shadow-pop-sm">
          Who built the ark?
        </div>
        <div className="grid flex-1 grid-cols-2 gap-2">
          {["Moses", "Noah", "David", "Paul"].map((label, i) => (
            <div
              key={label}
              className={cn(
                "flex items-center gap-2 rounded-xl border-2 border-ink px-3 text-sm font-bold",
                ANSWER_STYLES[i].bg,
                ANSWER_STYLES[i].text,
                i === 1 && "ring-4 ring-ink/80",
              )}
            >
              <AnswerShape index={i} className="h-4 w-4" />
              {label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ColorArt() {
  const tiles = ["red", "blue", "yellow", "green", "purple", "orange"] as const;
  return (
    <div className="absolute inset-0 bg-ink bg-seeds-dark p-5">
      <div className="mx-auto flex h-full max-w-xs flex-col gap-2.5">
        <div className="rotate-[1.5deg] rounded-2xl border-2 border-white/20 bg-white/10 px-4 py-3 text-center font-display text-sm font-extrabold text-white">
          PICK <span style={{ color: COLORS.yellow.hex }}>BLUE</span>
        </div>
        <div className="grid flex-1 grid-cols-3 gap-2">
          {tiles.map((t, i) => (
            <div
              key={t}
              className={cn("rounded-xl border-2 border-ink", i === 1 && "ring-4 ring-white")}
              style={{ backgroundColor: COLORS[t].hex }}
              aria-hidden
            />
          ))}
        </div>
      </div>
    </div>
  );
}
