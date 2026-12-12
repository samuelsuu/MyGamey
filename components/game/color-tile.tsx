"use client";

import { motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { COLORS, type ColorKey } from "@/features/color-game/engine";
import { cn } from "@/utils/cn";

export type ColorTileState = "idle" | "correct" | "wrong" | "lit" | "dim";

const sizes = {
  sm: "min-h-16 rounded-2xl",
  md: "min-h-24 rounded-3xl sm:min-h-28",
  lg: "min-h-28 rounded-[1.75rem] sm:min-h-36",
} as const;

/**
 * A big tappable colour tile. The colour name is exposed to assistive tech via aria-label;
 * visually the tile carries only colour (that's the game) plus an optional keyboard hint.
 */
export function ColorTile({
  color,
  onSelect,
  disabled = false,
  state = "idle",
  shortcut,
  size = "md",
  className,
}: {
  color: ColorKey;
  onSelect?: () => void;
  disabled?: boolean;
  state?: ColorTileState;
  shortcut?: string | number;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const info = COLORS[color];
  return (
    <motion.button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-label={shortcut !== undefined ? `${info.label} (key ${shortcut})` : info.label}
      whileTap={disabled ? undefined : { scale: 0.93 }}
      whileHover={disabled ? undefined : { y: -3 }}
      animate={
        state === "wrong"
          ? { x: [0, -10, 10, -6, 6, 0], scale: 1 }
          : state === "correct"
            ? { scale: [1, 1.08, 1] }
            : state === "lit"
              ? { scale: 1.06 }
              : { scale: 1, x: 0 }
      }
      transition={{ duration: state === "wrong" ? 0.4 : 0.25 }}
      className={cn(
        "relative w-full touch-manipulation select-none border-[3px] border-ink transition-[filter,opacity,box-shadow] duration-150",
        "shadow-[0_5px_0_0_rgb(0_0_0/0.45)] disabled:cursor-default",
        sizes[size],
        state === "lit" && "brightness-125 shadow-[0_0_0_6px_rgb(255_255_255/0.85),0_0_40px_10px_rgb(255_255_255/0.35)]",
        state === "dim" && "opacity-35 saturate-50",
        state === "correct" && "shadow-[0_0_0_5px_var(--color-leaf)]",
        state === "wrong" && "shadow-[0_0_0_5px_var(--color-berry)]",
        !disabled && state === "idle" && "cursor-pointer active:shadow-none",
        className,
      )}
      style={{ backgroundColor: info.hex }}
    >
      {shortcut !== undefined ? (
        <span aria-hidden className="absolute left-2.5 top-2 font-display text-xs font-extrabold opacity-60" style={{ color: info.text }}>
          {shortcut}
        </span>
      ) : null}
      {state === "correct" ? (
        <span aria-hidden className="absolute inset-0 grid place-items-center">
          <span className="grid h-11 w-11 place-items-center rounded-full border-2 border-ink bg-leaf text-white">
            <Check className="h-6 w-6" strokeWidth={3} />
          </span>
        </span>
      ) : null}
      {state === "wrong" ? (
        <span aria-hidden className="absolute inset-0 grid place-items-center">
          <span className="grid h-11 w-11 place-items-center rounded-full border-2 border-ink bg-berry text-white">
            <X className="h-6 w-6" strokeWidth={3} />
          </span>
        </span>
      ) : null}
    </motion.button>
  );
}
