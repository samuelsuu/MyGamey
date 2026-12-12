import Link from "next/link";
import { cn } from "@/utils/cn";

/** Harvest of LC mark: a wheat sprig in a rounded tile + wordmark. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("h-10 w-10", className)} aria-hidden>
      <rect x="1" y="1" width="38" height="38" rx="12" fill="#FF7A1A" stroke="#17122B" strokeWidth="2" />
      <path d="M20 33V13" stroke="#17122B" strokeWidth="2.5" strokeLinecap="round" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <ellipse cx="15.5" cy={15 + i * 5.5} rx="4.2" ry="2.3" transform={`rotate(-35 15.5 ${15 + i * 5.5})`} fill="#FFC928" stroke="#17122B" strokeWidth="1.6" />
          <ellipse cx="24.5" cy={15 + i * 5.5} rx="4.2" ry="2.3" transform={`rotate(35 24.5 ${15 + i * 5.5})`} fill="#FFC928" stroke="#17122B" strokeWidth="1.6" />
        </g>
      ))}
      <ellipse cx="20" cy="9.5" rx="2.4" ry="3.6" fill="#FFC928" stroke="#17122B" strokeWidth="1.6" />
    </svg>
  );
}

export function Logo({ dark = false, className, href = "/" }: { dark?: boolean; className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5", className)} aria-label="Harvest of LC – Games Arena home">
      <LogoMark />
      <span className="leading-none">
        <span className={cn("block font-display text-lg font-extrabold tracking-tight", dark ? "text-white" : "text-ink")}>Harvest of LC</span>
        <span className={cn("block text-[11px] font-bold uppercase tracking-[0.22em]", dark ? "text-sun" : "text-harvest-dark")}>Games Arena</span>
      </span>
    </Link>
  );
}
