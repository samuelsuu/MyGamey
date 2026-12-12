import { motion } from "framer-motion";
import { COLORS, type ReactionPayload, type ReversePayload } from "../engine";

/**
 * "PICK BLUE" / "DO NOT PICK RED OR GREEN". From level 3 the colour word can be painted in a
 * decoy ink (Stroop effect) – the *word* is what counts, which the screen-reader text states.
 */
export function InstructionBanner({ payload, challengeKey }: { payload: ReactionPayload | ReversePayload; challengeKey: string }) {
  const words = payload.kind === "reaction" ? [payload.instruction.color] : payload.instruction.colors;
  const ink = payload.instruction.ink;
  const negative = payload.kind === "reverse";
  const spoken = `${negative ? "Do not pick" : "Pick"} ${words.map((w) => COLORS[w].label).join(" or ")}`;

  return (
    <motion.div
      key={challengeKey}
      initial={{ opacity: 0, y: -12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className="text-center"
      aria-live="assertive"
    >
      <span className="sr-only">{spoken}</span>
      <div aria-hidden>
        <p className={negative ? "font-display text-xl font-extrabold tracking-widest text-berry sm:text-2xl" : "font-display text-xl font-extrabold tracking-widest text-white/70 sm:text-2xl"}>
          {payload.instruction.text}
        </p>
        <p className="mt-1 font-display text-5xl font-black uppercase leading-none tracking-tight sm:text-7xl">
          {words.map((w, i) => (
            <span key={w}>
              {i > 0 ? <span className="mx-2 text-2xl text-white/60 sm:text-4xl">or</span> : null}
              <span
                style={{
                  color: ink ? COLORS[ink].hex : "#FFFFFF",
                  textShadow: "0 3px 0 rgb(0 0 0 / 0.45)",
                }}
              >
                {COLORS[w].label}
              </span>
            </span>
          ))}
        </p>
      </div>
    </motion.div>
  );
}
