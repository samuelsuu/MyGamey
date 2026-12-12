import type { Metadata } from "next";
import { Notice } from "@/components/ui/feedback";
import { AccountForm } from "@/features/auth/account-form";
import { requireStaffPage } from "@/services/auth-service";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage({ searchParams }: PageProps<"/host/account">) {
  const staff = await requireStaffPage("/host/account");
  const params = await searchParams;
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="font-display text-4xl font-extrabold">Your account</h1>
      {params.welcome ? <Notice tone="success">Welcome to the team! Set a display name and password so you can sign in next time.</Notice> : null}
      <AccountForm email={staff.user.email ?? ""} displayName={staff.displayName} />
    </div>
  );
}
