import { LogOut, Shield } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { Badge } from "@/components/ui/feedback";
import type { StaffContext } from "@/services/auth-service";
import { HostNav } from "./host-nav";

const ROLE_LABEL = { super_admin: "Super admin", admin: "Admin", host: "Host" } as const;

/** Light "backstage" chrome for hosts: dashboard, quizzes, history, account. */
export function HostShell({ staff, children }: { staff: StaffContext; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b-2 border-ink/10 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Logo href="/host" />
          <HostNav isAdmin={staff.isAdmin} />
          <div className="ml-auto flex items-center gap-2">
            <Link href="/host/account" className="hidden text-right text-sm leading-tight sm:block">
              <span className="block font-semibold">{staff.displayName}</span>
              <Badge tone={staff.isAdmin ? "grape" : "harvest"} className="mt-0.5">
                {ROLE_LABEL[staff.role]}
              </Badge>
            </Link>
            {staff.isAdmin ? (
              <Link href="/admin" className="grid h-10 w-10 place-items-center rounded-xl bg-ink/5 hover:bg-ink/10" aria-label="Admin dashboard">
                <Shield className="h-5 w-5" />
              </Link>
            ) : null}
            <form action="/auth/signout" method="post">
              <button type="submit" className="grid h-10 w-10 place-items-center rounded-xl bg-ink/5 hover:bg-ink/10" aria-label="Sign out">
                <LogOut className="h-5 w-5" />
              </button>
            </form>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>
    </div>
  );
}
