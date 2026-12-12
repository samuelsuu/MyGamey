import { Wifi, WifiOff } from "lucide-react";
import type { ChannelStatus } from "@/hooks/use-session-channel";
import { cn } from "@/utils/cn";

export function ConnectionBadge({ status, className }: { status: ChannelStatus; className?: string }) {
  const label = status === "live" ? "Live" : status === "connecting" ? "Connecting" : "Reconnecting";
  return (
    <span
      role="status"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold",
        status === "live" ? "bg-leaf/20 text-leaf" : "bg-sun/20 text-sun",
        className,
      )}
    >
      {status === "live" ? <Wifi className="h-3.5 w-3.5" aria-hidden /> : <WifiOff className="h-3.5 w-3.5 animate-pulse" aria-hidden />}
      {label}
    </span>
  );
}
