import { cn } from "@/utils/cn";

/**
 * Answer option identities. Each option has a colour AND a shape so the game stays playable
 * for colour-blind players and on washed-out projectors.
 */
export const ANSWER_STYLES = [
  { name: "Berry triangle", bg: "bg-berry", text: "text-white", hex: "#E8436F", shape: "triangle" },
  { name: "Sky diamond", bg: "bg-sky", text: "text-white", hex: "#2F6FED", shape: "diamond" },
  { name: "Sun circle", bg: "bg-sun", text: "text-ink", hex: "#FFC928", shape: "circle" },
  { name: "Leaf square", bg: "bg-leaf", text: "text-white", hex: "#1FAE5B", shape: "square" },
] as const;

export function AnswerShape({ index, className }: { index: number; className?: string }) {
  const shape = ANSWER_STYLES[index % 4].shape;
  return (
    <svg viewBox="0 0 24 24" className={cn("h-6 w-6", className)} aria-hidden fill="currentColor">
      {shape === "triangle" ? <path d="M12 3 22 20H2Z" /> : null}
      {shape === "diamond" ? <path d="M12 2 22 12 12 22 2 12Z" /> : null}
      {shape === "circle" ? <circle cx="12" cy="12" r="10" /> : null}
      {shape === "square" ? <rect x="3" y="3" width="18" height="18" rx="2" /> : null}
    </svg>
  );
}
