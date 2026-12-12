"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BookOpen,
  Gamepad2,
  LayoutDashboard,
  LogOut,
  Menu,
  Tags,
  Trophy,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/layout/logo";
import type { AppRole } from "@/types/game";
import { cn } from "@/utils/cn";
import { ROLE_LABEL } from "./roles";

const NAV: { href: string; label: string; icon: LucideIcon; exact?: boolean }[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/quizzes", label: "Quizzes", icon: BookOpen },
  { href: "/admin/categories", label: "Categories", icon: Tags },
  { href: "/admin/sessions", label: "Sessions", icon: Gamepad2 },
  { href: "/admin/leaderboard", label: "Leaderboard", icon: Trophy },
  { href: "/admin/users", label: "Users", icon: Users },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-1">
      {NAV.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold transition-colors",
                active ? "bg-ink text-white shadow-[0_3px_0_0_var(--color-harvest)]" : "text-ink hover:bg-ink/5",
              )}
            >
              <Icon className={cn("h-5 w-5", active ? "text-sun" : "text-ink/60")} aria-hidden />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Footer({ displayName, role }: { displayName: string; role: AppRole }) {
  return (
    <div className="space-y-3 border-t-2 border-ink/10 pt-4">
      <div className="rounded-2xl bg-sun/30 px-3.5 py-3">
        <p className="truncate font-semibold">{displayName}</p>
        <p className="text-xs font-bold uppercase tracking-wider text-harvest-dark">{ROLE_LABEL[role]}</p>
      </div>
      <Link href="/host" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-ink/5">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Host dashboard
      </Link>
      <form action="/auth/signout" method="post">
        <button type="submit" className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-berry hover:bg-berry/10">
          <LogOut className="h-4 w-4" aria-hidden /> Sign out
        </button>
      </form>
    </div>
  );
}

function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link href="/admin" onClick={onNavigate} className="flex items-center gap-2.5">
      <LogoMark />
      <span className="leading-none">
        <span className="block font-display text-lg font-extrabold italic">Harvest <span className="text-harvest">Blitz</span></span>
        <span className="block text-[11px] font-bold uppercase tracking-[0.22em] text-harvest-dark">Admin</span>
      </span>
    </Link>
  );
}

/** Admin navigation: fixed rail on desktop, top bar + slide-in drawer on mobile. */
export function AdminSidebar({ displayName, role }: { displayName: string; role: AppRole }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 border-r-2 border-ink/10 bg-paper px-4 py-6 lg:flex">
        <Brand />
        <nav aria-label="Admin" className="flex-1">
          <NavLinks />
        </nav>
        <Footer displayName={displayName} role={role} />
      </aside>

      <div className="sticky top-0 z-40 flex h-16 items-center justify-between border-b-2 border-ink/10 bg-cream/90 px-4 backdrop-blur lg:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="admin-drawer"
          aria-label="Open admin menu"
          className="grid h-11 w-11 place-items-center rounded-xl border-2 border-ink bg-paper"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      <AnimatePresence>
        {open ? (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button type="button" aria-label="Close admin menu" className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
            <motion.aside
              id="admin-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Admin menu"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 400, damping: 38 }}
              className="relative flex h-full w-72 max-w-[85vw] flex-col gap-6 border-r-2 border-ink bg-paper px-4 py-5"
            >
              <div className="flex items-center justify-between">
                <Brand onNavigate={() => setOpen(false)} />
                <button type="button" onClick={() => setOpen(false)} aria-label="Close admin menu" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-ink/5">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav aria-label="Admin" className="flex-1 overflow-y-auto">
                <NavLinks onNavigate={() => setOpen(false)} />
              </nav>
              <Footer displayName={displayName} role={role} />
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
