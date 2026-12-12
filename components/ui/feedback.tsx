import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-2xl bg-ink/10", className)} />;
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "harvest" | "leaf" | "berry" | "sky" | "sun" | "grape" | "dark";
  className?: string;
}) {
  const tones = {
    neutral: "bg-ink/5 text-ink border-ink/10",
    harvest: "bg-harvest/15 text-harvest-dark border-harvest/30",
    leaf: "bg-leaf/15 text-[#137a3f] border-leaf/30",
    berry: "bg-berry/15 text-[#b51f4a] border-berry/30",
    sky: "bg-sky/15 text-[#1f4fb5] border-sky/30",
    sun: "bg-sun/30 text-[#7a5a00] border-sun/50",
    grape: "bg-grape/15 text-[#5a32b5] border-grape/30",
    dark: "bg-white/10 text-white border-white/20",
  } as const;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold", tones[tone], className)}>
      {children}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border-2 border-dashed border-ink/20 px-6 py-12 text-center", className)}>
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-sun/40 text-ink">{icon ?? <Inbox aria-hidden />}</div>
      <h3 className="font-display text-lg font-bold">{title}</h3>
      {description ? <p className="max-w-sm text-sm text-muted">{description}</p> : null}
      {action}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  dark = false,
  className,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-3 rounded-[var(--radius-card)] px-6 py-10 text-center", dark ? "bg-white/5" : "border-2 border-berry/40 bg-berry/5", className)}>
      <AlertTriangle className="h-8 w-8 text-berry" aria-hidden />
      <h3 className="font-display text-lg font-bold">{title}</h3>
      {message ? <p className={cn("max-w-md text-sm", dark ? "text-white/70" : "text-muted")}>{message}</p> : null}
      {onRetry ? (
        <button type="button" onClick={onRetry} className={cn("inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold", dark ? "bg-white/10 hover:bg-white/20" : "bg-ink text-white")}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Try again
        </button>
      ) : null}
    </div>
  );
}

export function Notice({ tone = "info", children, className }: { tone?: "info" | "success" | "error"; children: ReactNode; className?: string }) {
  const tones = {
    info: "bg-sky/10 border-sky/30 text-[#1f4fb5]",
    success: "bg-leaf/10 border-leaf/30 text-[#137a3f]",
    error: "bg-berry/10 border-berry/30 text-[#b51f4a]",
  } as const;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-2xl border px-4 py-3 text-sm font-medium", tones[tone], className)}>
      {children}
    </div>
  );
}
