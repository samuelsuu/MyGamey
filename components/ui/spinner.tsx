import { cn } from "@/utils/cn";

export function Spinner({ className, label = "Loading" }: { className?: string; label?: string }) {
  return (
    <svg className={cn("h-5 w-5 animate-spin", className)} viewBox="0 0 24 24" fill="none" role="status" aria-label={label}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function FullScreenLoader({ label = "Loading…", dark = false }: { label?: string; dark?: boolean }) {
  return (
    <div className={cn("flex min-h-dvh flex-col items-center justify-center gap-4", dark && "stage")}>
      <Spinner className="h-8 w-8" label={label} />
      <p className={cn("text-sm font-medium", dark ? "text-white/70" : "text-muted")}>{label}</p>
    </div>
  );
}
