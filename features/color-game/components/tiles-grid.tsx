"use client";

import { useEffect } from "react";
import { ColorTile, type ColorTileState } from "@/components/game/color-tile";
import { cn } from "@/utils/cn";
import type { ColorKey } from "../engine";

/** Grid of colour tiles with 1–9 keyboard shortcuts. Layout adapts to 4 / 6 / 9 tiles. */
export function TilesGrid({
  tiles,
  onPick,
  disabled,
  tileState,
}: {
  tiles: ColorKey[];
  onPick: (index: number) => void;
  disabled: boolean;
  tileState?: (index: number) => ColorTileState;
}) {
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number.parseInt(e.key, 10);
      if (Number.isInteger(n) && n >= 1 && n <= tiles.length) {
        e.preventDefault();
        onPick(n - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disabled, onPick, tiles.length]);

  const cols = tiles.length <= 4 ? "grid-cols-2" : tiles.length <= 6 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-3";

  return (
    <div role="group" aria-label="Colour tiles" className={cn("grid w-full max-w-xl gap-3 sm:gap-4", cols)}>
      {tiles.map((color, i) => (
        <ColorTile
          key={`${i}-${color}`}
          color={color}
          shortcut={i + 1}
          disabled={disabled}
          state={tileState?.(i) ?? "idle"}
          size={tiles.length > 6 ? "sm" : "md"}
          onSelect={() => onPick(i)}
        />
      ))}
    </div>
  );
}
