"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Send } from "lucide-react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { toast } from "@/components/ui/toast";
import { inviteSchema } from "@/lib/validation";
import { inviteUserAction } from "../actions";
import { useAdminAction } from "../use-admin-action";

type InviteValues = z.infer<typeof inviteSchema>;

/** Invites a host or admin by email (Supabase invitation link → /auth/callback). */
export function InviteForm({ canInviteAdmins }: { canInviteAdmins: boolean }) {
  const { run, pending } = useAdminAction();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteValues>({ resolver: zodResolver(inviteSchema), defaultValues: { email: "", role: "host" } });

  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-[1fr_10rem_auto] sm:items-end"
      onSubmit={handleSubmit(async (values) => {
        let message = "Invitation sent";
        const ok = await run(
          () => inviteUserAction(values),
          undefined,
          (data) => {
            message = data?.invited ? `Invitation sent to ${values.email}` : `${values.email} already had an account – role granted`;
          },
        );
        if (ok) {
          toast.success(message);
          reset();
        }
      })}
    >
      <Field label="Email address" htmlFor="invite-email" error={errors.email?.message}>
        <Input id="invite-email" type="email" autoComplete="off" placeholder="leader@example.org" aria-invalid={Boolean(errors.email)} {...register("email")} />
      </Field>
      <Field label="Role" htmlFor="invite-role">
        <Select id="invite-role" {...register("role")}>
          <option value="host">Host</option>
          {canInviteAdmins ? <option value="admin">Admin</option> : null}
        </Select>
      </Field>
      <Button type="submit" loading={pending} className="h-12">
        <Send className="h-4 w-4" aria-hidden /> Send invite
      </Button>
    </form>
  );
}
