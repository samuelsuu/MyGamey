import Link from "next/link";
import type { ReactNode } from "react";

export function AdminPageHeader({ title, description, actions, eyebrow }: { title: string; description?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-harvest-dark">{eyebrow}</p> : null}
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

/** Pill-style filter tabs rendered as links (works without JavaScript). */
export function FilterTabs({ items, label }: { items: { href: string; label: string; active: boolean; count?: number }[]; label: string }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={
            item.active
              ? "rounded-full border-2 border-ink bg-ink px-4 py-1.5 text-sm font-semibold text-white"
              : "rounded-full border-2 border-ink/15 bg-paper px-4 py-1.5 text-sm font-semibold hover:border-ink"
          }
        >
          {item.label}
          {item.count !== undefined ? <span className="ml-1.5 opacity-60">{item.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
