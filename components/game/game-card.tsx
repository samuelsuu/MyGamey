"use client";

import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

/** Large, tactile game tile used on the landing and game-selection pages. */
export function GameCard({
  title,
  tagline,
  description,
  href,
  cta,
  accent,
  art,
  features,
  secondary,
}: {
  title: string;
  tagline: string;
  description: string;
  href: string;
  cta: string;
  accent: "harvest" | "grape";
  art: ReactNode;
  features?: string[];
  secondary?: { href: string; label: string };
}) {
  return (
    <motion.article
      whileHover={{ y: -6, rotate: accent === "harvest" ? -0.6 : 0.6 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-[2rem] border-2 border-ink shadow-pop",
        accent === "harvest" ? "bg-harvest" : "bg-grape text-white",
      )}
    >
      <div className="relative h-48 overflow-hidden border-b-2 border-ink sm:h-56">{art}</div>
      <div className="flex flex-1 flex-col gap-3 p-6">
        <p className={cn("text-xs font-extrabold uppercase tracking-[0.2em]", accent === "harvest" ? "text-ink/70" : "text-white/70")}>{tagline}</p>
        <h3 className="font-display text-3xl font-extrabold leading-tight">{title}</h3>
        <p className={cn("text-[15px]", accent === "harvest" ? "text-ink/80" : "text-white/85")}>{description}</p>
        {features ? (
          <ul className="mt-1 flex flex-wrap gap-2">
            {features.map((f) => (
              <li key={f} className={cn("rounded-full border-2 px-3 py-1 text-xs font-bold", accent === "harvest" ? "border-ink/20 bg-white/40" : "border-white/25 bg-white/10")}>
                {f}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
          <Link
            href={href}
            className={cn(
              "inline-flex h-12 items-center gap-2 rounded-2xl border-2 border-ink px-5 font-semibold transition-transform hover:-translate-y-0.5",
              accent === "harvest" ? "bg-ink text-white" : "bg-sun text-ink",
            )}
          >
            {cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
          {secondary ? (
            <Link href={secondary.href} className="text-sm font-semibold underline decoration-2 underline-offset-4">
              {secondary.label}
            </Link>
          ) : null}
        </div>
      </div>
    </motion.article>
  );
}
