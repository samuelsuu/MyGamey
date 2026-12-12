import { Badge } from "@/components/ui/feedback";
import type { SessionStatus } from "@/types/game";

const TONE: Record<SessionStatus, "sky" | "leaf" | "sun" | "neutral" | "berry"> = {
  waiting: "sky",
  active: "leaf",
  paused: "sun",
  completed: "neutral",
  cancelled: "berry",
};

export function SessionStatusBadge({ status }: { status: SessionStatus }) {
  return <Badge tone={TONE[status]}>{status}</Badge>;
}

export function GameTypeBadge({ type }: { type: "quiz" | "color" }) {
  return <Badge tone={type === "quiz" ? "harvest" : "grape"}>{type === "quiz" ? "Quiz" : "Pick the Color"}</Badge>;
}
