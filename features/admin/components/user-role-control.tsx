"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import type { AppRole } from "@/types/game";
import { setUserRoleAction } from "../actions";
import { useAdminAction } from "../use-admin-action";

type RoleChoice = AppRole | "none";

const OPTIONS: { value: RoleChoice; label: string; superOnly?: boolean }[] = [
  { value: "none", label: "No access" },
  { value: "host", label: "Host" },
  { value: "admin", label: "Admin", superOnly: true },
  { value: "super_admin", label: "Super admin", superOnly: true },
];

/**
 * Role selector for one user. Non-super admins can only manage hosts; the database enforces
 * the same rules (set_user_role / revoke_user_role), this just avoids offering dead ends.
 */
export function UserRoleControl({
  userId,
  name,
  currentRole,
  viewerIsSuperAdmin,
  isSelf,
}: {
  userId: string;
  name: string;
  currentRole: AppRole | null;
  viewerIsSuperAdmin: boolean;
  isSelf: boolean;
}) {
  const id = useId();
  const { run, pending } = useAdminAction();
  const [value, setValue] = useState<RoleChoice>(currentRole ?? "none");
  const lockedByRank = !viewerIsSuperAdmin && (currentRole === "admin" || currentRole === "super_admin");
  const disabled = isSelf || lockedByRank;

  if (disabled) {
    return <p className="text-xs text-muted">{isSelf ? "You can't change your own role" : "Only super admins can change admins"}</p>;
  }

  const changed = value !== (currentRole ?? "none");
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void run(
          () => setUserRoleAction(userId, value === "none" ? null : value),
          value === "none" ? `Access removed for ${name}` : `${name} is now ${OPTIONS.find((o) => o.value === value)?.label}`,
        );
      }}
    >
      <label htmlFor={id} className="sr-only">
        Role for {name}
      </label>
      <Select id={id} value={value} onChange={(e) => setValue(e.target.value as RoleChoice)} className="h-10 w-40 text-sm">
        {OPTIONS.filter((o) => !o.superOnly || viewerIsSuperAdmin).map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
      <Button type="submit" size="sm" variant={value === "none" && changed ? "danger" : "dark"} disabled={!changed} loading={pending}>
        Save
      </Button>
    </form>
  );
}
