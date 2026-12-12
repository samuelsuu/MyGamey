import type { Metadata } from "next";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { requireAdminPage } from "@/services/auth-service";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · Harvest Blitz" } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const ctx = await requireAdminPage("/admin");
  return (
    <div className="flex min-h-dvh flex-col bg-cream bg-seeds lg:flex-row">
      <AdminSidebar displayName={ctx.displayName} role={ctx.role} />
      <main id="main" className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
