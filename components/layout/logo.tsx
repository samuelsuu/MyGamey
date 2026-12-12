import Link from "next/link";
import { cn } from "@/utils/cn";

export const BRAND = {
  name: "Harvest Blitz",
  church: "Lightworld City",
  tagline: "Play. Shout. Win.",
} as const;

/** Harvest Blitz mark: a wheat sprig in a rounded tile, charged with a lightning bolt. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 40" className={cn("h-10 w-11", className)} aria-hidden>
      <rect x="1" y="1" width="38" height="38" rx="12" fill="#FF7A1A" stroke="#17122B" strokeWidth="2" />
      <path d="M20 33V13" stroke="#17122B" strokeWidth="2.5" strokeLinecap="round" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <ellipse cx="15.5" cy={15 + i * 5.5} rx="4.2" ry="2.3" transform={`rotate(-35 15.5 ${15 + i * 5.5})`} fill="#FFC928" stroke="#17122B" strokeWidth="1.6" />
          <ellipse cx="24.5" cy={15 + i * 5.5} rx="4.2" ry="2.3" transform={`rotate(35 24.5 ${15 + i * 5.5})`} fill="#FFC928" stroke="#17122B" strokeWidth="1.6" />
        </g>
      ))}
      <ellipse cx="20" cy="9.5" rx="2.4" ry="3.6" fill="#FFC928" stroke="#17122B" strokeWidth="1.6" />
      {/* lightning badge */}
      <circle cx="35" cy="31" r="8.5" fill="#17122B" />
      <path d="M36.5 24.5 L31 32 H35 L33.5 37.5 L39.5 29.5 H35.5 Z" fill="#FFC928" stroke="#FFC928" strokeWidth="0.8" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ dark = false, className, href = "/" }: { dark?: boolean; className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5", className)} aria-label={`${BRAND.name} by ${BRAND.church} – home`}>
      <LogoMark />
      <span className="leading-none">
        <span className={cn("block font-display text-xl font-extrabold italic tracking-tight", dark ? "text-white" : "text-ink")}>
          Harvest <span className={dark ? "text-sun" : "text-harvest"}>Blitz</span>
        </span>
        <span className={cn("mt-0.5 block text-[10px] font-bold uppercase tracking-[0.2em]", dark ? "text-white/60" : "text-muted")}>
          by {BRAND.church}
        </span>
      </span>
    </Link>
  );
}
