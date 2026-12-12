"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Trophy } from "lucide-react";
import { AnswerShape, ANSWER_STYLES } from "@/features/quiz/answer-styles";
import { COLORS } from "@/features/color-game/engine";

/** Playful, layered "stickers" for the landing hero. Pure decoration (aria-hidden). */
export function HeroCollage() {
  const reduced = useReducedMotion();
  const float = (delay: number) =>
    reduced ? {} : { animate: { y: [0, -10, 0] }, transition: { duration: 5, repeat: Infinity, ease: "easeInOut" as const, delay } };

  return (
    <div aria-hidden className="relative mx-auto h-[360px] w-full max-w-[460px] sm:h-[420px]">
      <motion.div {...float(0)} className="absolute left-2 top-6 w-56 rotate-[-6deg] rounded-[1.75rem] border-2 border-ink bg-white p-4 shadow-pop">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-muted">Game PIN</p>
        <p className="font-display text-4xl font-black tracking-wider">482 917</p>
        <div className="mt-3 flex -space-x-2">
          {["#FF7A1A", "#1FAE5B", "#2F6FED", "#E8436F", "#FFC928"].map((c) => (
            <span key={c} className="h-8 w-8 rounded-full border-2 border-ink" style={{ background: c }} />
          ))}
          <span className="grid h-8 place-items-center rounded-full border-2 border-ink bg-ink px-2 text-xs font-bold text-white">+38</span>
        </div>
      </motion.div>

      <motion.div {...float(1.2)} className="absolute right-0 top-0 w-52 rotate-[5deg] rounded-[1.75rem] border-2 border-ink bg-ink p-3 shadow-pop">
        <div className="grid grid-cols-3 gap-1.5">
          {(["red", "blue", "green", "yellow", "purple", "orange"] as const).map((k) => (
            <span key={k} className="aspect-square rounded-lg border-2 border-ink" style={{ background: COLORS[k].hex }} />
          ))}
        </div>
        <p className="mt-2 text-center font-display text-sm font-extrabold text-white">
          DO NOT PICK <span style={{ color: COLORS.red.hex }}>RED</span>
        </p>
      </motion.div>

      <motion.div {...float(0.6)} className="absolute bottom-6 left-8 w-64 rotate-[3deg] rounded-[1.75rem] border-2 border-ink bg-harvest p-3 shadow-pop sm:left-14">
        <div className="grid grid-cols-2 gap-1.5">
          {ANSWER_STYLES.map((s, i) => (
            <span key={s.name} className={`flex h-12 items-center justify-center rounded-xl border-2 border-ink ${s.bg} ${s.text}`}>
              <AnswerShape index={i} />
            </span>
          ))}
        </div>
      </motion.div>

      <motion.div {...float(1.8)} className="absolute bottom-0 right-4 flex rotate-[-4deg] items-center gap-2 rounded-full border-2 border-ink bg-sun px-4 py-2 font-display font-extrabold shadow-pop-sm">
        <Trophy className="h-5 w-5" /> 1st · 4,820 pts
      </motion.div>
    </div>
  );
}
