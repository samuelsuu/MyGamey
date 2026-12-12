import { ShieldCheck, UserPlus, Users } from "lucide-react";
import { ROLE_LABEL } from "@/components/admin/roles";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState } from "@/components/ui/feedback";
import { InviteForm } from "@/features/admin/components/invite-form";
import { UserRoleControl } from "@/features/admin/components/user-role-control";
import { listUsers, type AdminUserRow } from "@/services/admin-service";
import { requireAdminPage } from "@/services/auth-service";
import { formatDate } from "@/utils/format";

export const metadata = { title: "Users & roles" };

const PERMISSIONS = [
  { role: "Host", text: "Create and edit their own quizzes, host any published quiz, run Pick the Color sessions and see their own game history." },
  { role: "Admin", text: "Everything a host can do, plus this dashboard: publish quizzes, manage categories, moderate any session, view all results and manage hosts." },
  { role: "Super admin", text: "Everything an admin can do, plus granting or removing admin and super-admin roles." },
];

export default async function AdminUsersPage() {
  const ctx = await requireAdminPage("/admin/users");
  const users = await listUsers(ctx.supabase);
  const staff = users.filter((u) => u.role);
  const others = users.filter((u) => !u.role);
  const isSuper = ctx.role === "super_admin";

  return (
    <>
      <AdminPageHeader eyebrow="Access" title="Users & roles" description="Invite leaders to host games and decide who can administer the arena." />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-harvest" aria-hidden /> Invite by email
          </CardTitle>
          <CardDescription>They&apos;ll get a sign-in link by email and land on the host dashboard.</CardDescription>
          <div className="mt-4">
            <InviteForm canInviteAdmins={isSuper} />
          </div>
        </Card>
        <Card className="bg-sun/20">
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" aria-hidden /> What each role can do
          </CardTitle>
          <dl className="mt-3 space-y-2 text-sm">
            {PERMISSIONS.map((p) => (
              <div key={p.role}>
                <dt className="font-semibold">{p.role}</dt>
                <dd className="text-muted">{p.text}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <UserSection
        title="Staff"
        description="Administrators and hosts"
        users={staff}
        viewerId={ctx.user.id}
        viewerIsSuperAdmin={isSuper}
        empty="No staff yet."
      />
      <UserSection
        title="Other accounts"
        description="Signed up but without access – assign a role to let them host."
        users={others}
        viewerId={ctx.user.id}
        viewerIsSuperAdmin={isSuper}
        empty="Everyone with an account already has a role."
      />
    </>
  );
}

function UserSection({
  title,
  description,
  users,
  viewerId,
  viewerIsSuperAdmin,
  empty,
}: {
  title: string;
  description: string;
  users: AdminUserRow[];
  viewerId: string;
  viewerIsSuperAdmin: boolean;
  empty: string;
}) {
  return (
    <section className="mt-8" aria-labelledby={`section-${title}`}>
      <h2 id={`section-${title}`} className="font-display text-xl font-extrabold">
        {title} <span className="text-base font-semibold text-muted">({users.length})</span>
      </h2>
      <p className="mb-3 text-sm text-muted">{description}</p>
      {users.length === 0 ? (
        <EmptyState icon={<Users aria-hidden />} title={empty} />
      ) : (
        <ul className="divide-y-2 divide-ink/5 overflow-hidden rounded-[var(--radius-card)] border-2 border-ink bg-paper">
          {users.map((u) => {
            const name = u.display_name ?? u.email ?? "Unnamed";
            return (
              <li key={u.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    <span className="truncate">{name}</span>
                    {u.role ? <Badge tone={u.role === "host" ? "sky" : "harvest"}>{ROLE_LABEL[u.role]}</Badge> : null}
                    {u.id === viewerId ? <Badge>You</Badge> : null}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {u.email ?? "no email"} · joined {formatDate(u.created_at, "d MMM yyyy")}
                  </p>
                </div>
                <UserRoleControl userId={u.id} name={name} currentRole={u.role} viewerIsSuperAdmin={viewerIsSuperAdmin} isSelf={u.id === viewerId} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
