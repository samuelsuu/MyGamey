import { cn } from "@/utils/cn";
import { initials } from "@/utils/format";

const PALETTE = [
  ["#FF7A1A", "#17122B"],
  ["#FFC928", "#17122B"],
  ["#1FAE5B", "#FFFFFF"],
  ["#E8436F", "#FFFFFF"],
  ["#2F6FED", "#FFFFFF"],
  ["#7B4DE0", "#FFFFFF"],
  ["#14B8B0", "#17122B"],
  ["#F25CA8", "#FFFFFF"],
] as const;

const SHAPES = ["rounded-full", "rounded-2xl", "rounded-[40%_60%_55%_45%/50%_45%_55%_50%]", "rounded-[30%]"];

const sizes = { xs: "h-7 w-7 text-[10px]", sm: "h-9 w-9 text-xs", md: "h-12 w-12 text-sm", lg: "h-16 w-16 text-lg", xl: "h-24 w-24 text-2xl" };

/** Deterministic, colourful avatar from the participant's server-assigned seed. */
export function ParticipantAvatar({
  name,
  seed,
  size = "md",
  className,
  dimmed,
}: {
  name: string;
  seed: number;
  size?: keyof typeof sizes;
  className?: string;
  dimmed?: boolean;
}) {
  const [bg, fg] = PALETTE[Math.abs(seed) % PALETTE.length];
  const shape = SHAPES[Math.abs(Math.floor(seed / 7)) % SHAPES.length];
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid shrink-0 place-items-center border-2 border-ink font-display font-extrabold",
        sizes[size],
        shape,
        dimmed && "opacity-40 grayscale",
        className,
      )}
      style={{ backgroundColor: bg, color: fg }}
    >
      {initials(name)}
    </span>
  );
}
