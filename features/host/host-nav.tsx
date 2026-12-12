"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/utils/cn";

const ITEMS = [
  { href: "/host", label: "Dashboard", exact: true },
  { href: "/host/quizzes", label: "Quizzes" },
  { href: "/host/history", label: "History" },
];

export function HostNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Host" className="flex items-center gap-1 overflow-x-auto">
      {ITEMS.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn("whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold hover:bg-ink/5", active && "bg-ink text-white hover:bg-ink")}
          >
            {item.label}
          </Link>
        );
      })}
      {isAdmin ? (
        <Link href="/admin" className="whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold hover:bg-ink/5 sm:hidden">
          Admin
        </Link>
      ) : null}
    </nav>
  );
}
