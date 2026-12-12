import type { ColorMode } from "@/lib/scoring";
import { COLORS, type ColorKey } from "../engine";

const ART: Record<ColorMode, ColorKey[]> = {
  reaction: ["blue", "red", "yellow", "green"],
  memory: ["red", "blue", "green", "yellow"],
  reverse: ["red", "teal", "purple", "orange"],
};

/** Small decorative tile cluster for mode cards. */
export function ModeArt({ mode, className }: { mode: ColorMode; className?: string }) {
  const tiles = ART[mode];
  return (
    <div className={className} aria-hidden>
      <div className="grid grid-cols-2 gap-2">
        {tiles.map((c, i) => (
          <span
            key={c}
            className="block aspect-square rounded-xl border-2 border-ink"
            style={{
              backgroundColor: COLORS[c].hex,
              transform: `rotate(${[-6, 4, 3, -4][i]}deg)`,
              opacity: mode === "reverse" && i === 0 ? 0.35 : 1,
            }}
          />
        ))}
      </div>
    </div>
  );
}
