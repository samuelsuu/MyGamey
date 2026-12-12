"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Mail } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { cn } from "@/utils/cn";

const schema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().optional(),
});
type Values = z.infer<typeof schema>;

/** Only allow same-site relative redirects after sign-in (prevents open redirects). */
function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/host";
  return value;
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(
    params.get("error") ? { tone: "error", text: "That sign-in link was invalid or has expired. Please try again." } : null,
  );
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setMessage(null);
    const supabase = getBrowserSupabase();
    if (mode === "password") {
      if (!values.password) {
        setMessage({ tone: "error", text: "Enter your password." });
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email: values.email, password: values.password });
      if (error) {
        setMessage({ tone: "error", text: error.message === "Invalid login credentials" ? "Email or password is incorrect." : error.message });
        return;
      }
      router.replace(next);
      router.refresh();
    } else {
      const { error } = await supabase.auth.signInWithOtp({
        email: values.email,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: false },
      });
      setMessage(
        error
          ? { tone: "error", text: error.message.includes("Signups not allowed") ? "No host account exists for that email. Ask an administrator for an invite." : error.message }
          : { tone: "success", text: "Check your inbox – we sent you a sign-in link." },
      );
    }
  }

  return (
    <section className="rounded-[2rem] border-2 border-ink bg-paper p-6 shadow-pop sm:p-8" aria-labelledby="login-title">
      <h1 id="login-title" className="font-display text-3xl font-extrabold">
        Host sign in
      </h1>
      <p className="mt-1 text-muted">For game hosts and administrators. Players don&apos;t need an account.</p>

      <div className="mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-ink/5 p-1" role="tablist" aria-label="Sign-in method">
        {(
          [
            ["password", "Password", KeyRound],
            ["magic", "Email link", Mail],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={mode === key}
            onClick={() => setMode(key)}
            className={cn("flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-semibold", mode === key ? "bg-white shadow-sm" : "text-muted")}
          >
            <Icon className="h-4 w-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} {...register("email")} />
        </Field>
        {mode === "password" ? (
          <Field label="Password" htmlFor="password">
            <Input id="password" type="password" autoComplete="current-password" {...register("password")} />
          </Field>
        ) : null}
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {mode === "password" ? "Sign in" : "Send me a link"}
        </Button>
      </form>
    </section>
  );
}
