"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { toast } from "@/components/ui/toast";
import { getBrowserSupabase } from "@/lib/supabase/client";

export function AccountForm({ email, displayName }: { email: string; displayName: string }) {
  const router = useRouter();
  const [name, setName] = useState(displayName);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 60) {
      toast.error("Display name must be 1–60 characters.");
      return;
    }
    setSavingName(true);
    const supabase = getBrowserSupabase();
    const { data } = await supabase.auth.getUser();
    const { error } = await supabase.from("profiles").update({ display_name: trimmed }).eq("id", data.user?.id ?? "");
    setSavingName(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Display name updated");
      router.refresh();
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 10) {
      toast.error("Use at least 10 characters.");
      return;
    }
    if (password !== confirm) {
      toast.error("Passwords don't match.");
      return;
    }
    setSavingPassword(true);
    const { error } = await getBrowserSupabase().auth.updateUser({ password });
    setSavingPassword(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Password saved");
      setPassword("");
      setConfirm("");
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <form onSubmit={saveName} className="space-y-4">
          <p className="text-sm text-muted">
            Signed in as <strong className="text-ink">{email}</strong>
          </p>
          <Field label="Display name" htmlFor="display-name">
            <Input id="display-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Button type="submit" loading={savingName}>
            Save name
          </Button>
        </form>
      </Card>
      <Card>
        <form onSubmit={savePassword} className="space-y-4">
          <h2 className="font-display text-xl font-extrabold">Password</h2>
          <Field label="New password" htmlFor="new-password" hint="At least 10 characters.">
            <Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirm password" htmlFor="confirm-password">
            <Input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <Button type="submit" variant="dark" loading={savingPassword}>
            Set password
          </Button>
        </form>
      </Card>
    </div>
  );
}
